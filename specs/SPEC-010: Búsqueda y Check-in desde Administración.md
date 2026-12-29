# SPEC-010: Búsqueda y Check-in desde Administración

* **Estado:** Implementado (SDD), v1. Pendiente: D-1
* **Capa:** Dominio (`src/domain/adminSearch.ts`), infraestructura (`src/infra/registrationSearch.ts`, `src/infra/qrScanner.ts`, Supabase) y presentación (`AdminMenu`, `CheckInSearch`, `QrScannerView`, `RegistrationDetails`, `Toast`)
* **Dependencias:** `SPEC-001` (`validateRut`, `normalizeRut`), `SPEC-007` (`registration_by_id`, `fetchRegistration`, `isRegistrationId`), `SPEC-008` (`is_admin`, `setCheckIn`, `CheckInPanel`, `/admin`)
* **Metodología:** TDD (Vitest + React Testing Library)

## 1. Objetivo y Alcance

El día del paseo, el organizador encuentra una inscripción desde `/admin`, ve a todo el grupo, registra el ingreso y pasa al siguiente. Puede buscarla de cuatro formas: escaneando el QR del comprobante, escaneando el QR del carnet, o escribiendo el RUT o el ID de registro.

El check-in sigue siendo **por grupo** (SPEC-008 §6.5).

**Fuera de alcance:** check-in por persona, búsqueda por nombre, leer el código PDF417 de carnets y funcionamiento sin conexión.

Los casos de prueba usan una serie propia: `BU-`.

---

## 2. Supabase: `registration_ids_by_rut`

`subscribers` sigue con RLS y sin policies. Para buscar por RUT se agrega una función que solo pueden usar los admins y que devuelve únicamente los `ID_REGISTRO`:

```sql
create or replace function public.registration_ids_by_rut(p_rut text)
returns setof text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  wanted text := upper(regexp_replace(p_rut, '[^0-9kK]', '', 'g'));
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select distinct lower(trim(s."ID_REGISTRO"))
      from public.subscribers s
     where upper(regexp_replace(s."RUT", '[^0-9kK]', '', 'g')) = wanted;
end;
$$;

revoke execute on function public.registration_ids_by_rut(text) from public, anon;
grant execute on function public.registration_ids_by_rut(text) to authenticated;

notify pgrst, 'reload schema';
```

* La comparación ignora puntos, guion, mayúsculas y cualquier otro carácter, igual en los dos lados. Por eso una fila de prueba `PRUEBA-12345678-5` también coincide con `12345678-5`.
* Con los `ID_REGISTRO` obtenidos, el grupo completo se lee con `fetchRegistration` (SPEC-007), sin cambios.

---

## 3. Dominio (`src/domain/adminSearch.ts`)

```ts
export type SearchTarget = { kind: 'id'; id: string } | { kind: 'rut'; rut: string }
export type ScanMode = 'receipt' | 'idCard'

/** Lo escrito a mano: un UUID o un RUT válido. `null` si no es ninguno. */
export function parseSearchInput(value: string): SearchTarget | null

/** El texto de un QR, según lo que se está escaneando. `null` si no corresponde. */
export function parseScannedCode(value: string, mode: ScanMode): SearchTarget | null
```

* `parseSearchInput` recorta espacios. El RUT se devuelve con `normalizeRut`.
* `receipt`: acepta una URL con ruta `/inscripcion/{UUID}` (con o sin `/` final) o un UUID suelto. La SPA **nunca navega** a la URL escaneada: solo usa el UUID.
* `idCard`: acepta una URL con el parámetro `RUN`, con un RUT que pase `validateRut`.
* **Supuesto a verificar (D-1):** el QR del carnet tiene la forma `https://…registrocivil.cl/docstatus?RUN=12345678-5&type=CEDULA&…`.

---

## 4. Infraestructura

### 4.1. `src/infra/registrationSearch.ts`

```ts
export type RutSearchResult =
  | { kind: 'found'; ids: string[] }
  | { kind: 'not_found' }
  | { kind: 'forbidden' }
  | { kind: 'error' }

export async function findRegistrationIdsByRut(rut: string): Promise<RutSearchResult>
```

* Llama a `rpc('registration_ids_by_rut', { p_rut })` con timeout de 5 s.
* Error `42501` o respuesta `401` → `forbidden`. Arreglo vacío → `not_found`. Otro error, excepción, forma inesperada o falta de configuración → `error`. Nunca lanza.

### 4.2. `src/infra/qrScanner.ts`

```ts
export type ScannerHandle = { stop: () => void }
/** Abre la cámara trasera y avisa cada QR leído. `null` si no hay cámara o permiso. */
export async function startQrScanner(video: HTMLVideoElement, onCode: (text: string) => void, isCancelled?: () => boolean): Promise<ScannerHandle | null>
```

* Usa la librería `qr-scanner` (dependencia nueva), cargada con `import()` al abrir el escáner para no aumentar el bundle del registro público.
* La cámara requiere HTTPS (o `localhost`).

---

## 5. Presentación

### 5.1. Tabs en `AdminMenu`

* Encabezado de sesión como hoy y, debajo, dos tabs: **Check-in** (por defecto) y **Gestión** (las tres tarjetas actuales, sin cambios).
* Patrón ARIA `tablist` / `tab` / `tabpanel`, con flechas izquierda y derecha.
* Los dos paneles quedan montados (el inactivo con `hidden`), para no perder lo escrito. Al salir de Check-in se apaga la cámara.

### 5.2. `CheckInSearch`

**Vista de búsqueda**

* Botones **"Escanear comprobante"** y **"Escanear carnet"**.
* Campo **"RUT o ID de registro"** y botón **"Buscar"**. Entrada no válida → *"Escribe un RUT o un ID de registro válido"* y no se consulta.
* Mientras busca: *"Buscando…"* con `role="status"`; no se admite otra búsqueda.
* `not_found` → *"No encontramos una inscripción."*. `error` → *"No pudimos buscar. Intenta de nuevo."*. Se conserva lo escrito. `forbidden` → `signOut({ expired: true })`.
* Si el RUT está en más de una inscripción: lista con el nombre del contacto principal y la fecha de cada una, para elegir.

**Vista de resultado**

* Botón **"Volver"**, y la misma información que `/inscripcion`: estado del pago, `CheckInPanel`, fecha, contacto y personas. Para compartirla, `RegistrationDetails` se mueve de `RegistrationLookupPage` a su propio archivo.
* Tras un check-in se vuelve a leer la inscripción (sin estado optimista), como en SPEC-008 §6.5.
* "Volver" queda deshabilitado mientras se guarda un check-in y quita el toast.
* "Volver" limpia el resultado y el campo. Si se llegó escaneando, reabre la cámara en el mismo modo.

### 5.3. `QrScannerView`

* Un marco azul sobre el video indica dónde poner el QR (se lee todo el cuadrado).
* Video, texto de ayuda según el modo y botón **"Cancelar"**.
* Un código que no corresponde al modo muestra *"Ese código no es un comprobante de inscripción."* o *"Ese código no es un carnet."* y sigue escaneando.
* El primer código válido detiene la cámara e inicia la búsqueda. La cámara también se detiene al cancelar, cambiar de tab o desmontar.
* Sin cámara o permiso: `role="alert"` *"No pudimos usar la cámara. Revisa el permiso o escribe el RUT o el ID."*.

### 5.4. Mensajes del check-in

* `ok` → toast (`Toast`, `role="status"`, sin librería) *"Ingreso registrado"* o *"Ingreso deshecho"*. Desaparece a los 4 s.
* Los errores siguen junto al botón, con los textos de SPEC-008 §6.5, y no desaparecen solos.
* El toast es solo de `/admin`; `/inscripcion` no cambia.

---

## 6. Privacidad

El video se procesa en el dispositivo y no se guarda. Del carnet solo se usa el RUN, para la consulta; el resto del código se descarta. No se publica una versión nueva de la Política.

---

## 7. Pendientes

| ID | Tema | Estado |
| --- | --- | --- |
| D-1 | Confirmar el formato del QR con carnets reales, antiguos y nuevos | Pendiente. Si difiere, cambia `parseScannedCode` |
| D-2 | Ejecutar el SQL de §2 en Supabase | Hecho |

---

## 8. Matriz de Casos de Prueba (TDD)

| ID | Unidad | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `BU-01` | `parseSearchInput` | UUID con espacios; RUT con puntos y `k` | `id` recortado; `rut` normalizado |
| `BU-02` | `parseSearchInput` | Vacío, texto libre, RUT con dígito errado | `null` |
| `BU-03` | `parseScannedCode` `receipt` | URL del comprobante, con y sin `/`; UUID suelto | `id` |
| `BU-04` | `parseScannedCode` `receipt` | Otra URL, texto, QR de carnet | `null` |
| `BU-05` | `parseScannedCode` `idCard` | URL con `RUN` válido | `rut` |
| `BU-06` | `parseScannedCode` `idCard` | Sin `RUN`, `RUN` inválido, QR de comprobante | `null` |
| `BU-07` | `findRegistrationIdsByRut` | 1 y 2 ids; `[]` | `found`; `not_found` |
| `BU-08` | `findRegistrationIdsByRut` | `42501` / `401`; otro error, excepción, sin configuración | `forbidden`; `error` |
| `BU-09` | `startQrScanner` | Lectura; sin permiso | Avisa el texto y `stop` libera la cámara; `null` |
| `BU-10` | `AdminMenu` | Montar y cambiar de tab (clic y flechas) | Check-in por defecto; lo escrito se conserva |
| `BU-11` | `CheckInSearch` | Entrada no válida | Error de campo, sin consultas |
| `BU-12` | `CheckInSearch` | Buscar por ID | `fetchRegistration(id)` y vista de resultado |
| `BU-13` | `CheckInSearch` | Buscar por RUT | Se muestra todo el grupo, no solo ese RUT |
| `BU-14` | `CheckInSearch` | RUT en dos inscripciones | Lista para elegir |
| `BU-15` | `CheckInSearch` | `not_found`, `error`, `forbidden` | Mensajes de §5.2; `signOut({ expired: true })` |
| `BU-16` | `CheckInSearch` | Check-in y deshacer con `ok` | `setCheckIn`, recarga y toast |
| `BU-17` | `CheckInSearch` | Check-in con error | Mensaje de SPEC-008, sin toast |
| `BU-18` | `CheckInSearch` | "Volver" tras escribir; tras escanear | Búsqueda limpia; cámara reabierta en el mismo modo |
| `BU-19` | `QrScannerView` | Código que no corresponde y luego uno válido | Mensaje; luego una sola búsqueda y cámara detenida |
| `BU-20` | `QrScannerView` | Cancelar, cambiar de tab, desmontar; sin permiso | `stop` llamado; alerta de §5.3 |
| `BU-21` | `Toast` | Pasan 4 s | Desaparece |

Los casos `AD-22` a `AD-31` pasan a abrir primero el tab **Gestión**; `AD-32` a `AD-39` y la serie `RL-` no cambian.

---

## 9. Criterios de Aceptación

1. `pnpm test:run`, `pnpm lint` y `pnpm build` en verde.
2. SQL de §2 aplicado. Sin sesión, `rpc('registration_ids_by_rut')` falla por permisos.
3. Prueba manual en un iPhone (Safari) y un Android (Chrome) con HTTPS: escanear un comprobante y carnets antiguos y nuevos, buscar por RUT y por ID, hacer y deshacer el check-in.
4. `CLAUDE.md` actualizado con este spec y sus módulos.
