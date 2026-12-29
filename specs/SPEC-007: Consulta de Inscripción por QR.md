# SPEC-007: Consulta de Inscripción por QR

* **Estado:** Implementado (SDD), v1. Pendiente externo: D-1 (§8)
* **Capa:** Dominio (`src/domain/registrationLookup.ts`), contenido (`src/content/legal/`), infraestructura (`src/infra/supabaseClient.ts`, `src/infra/registrationLookup.ts`, Supabase), router (`src/ui/router.ts`) y presentación (`RegistrationLookupPage`, `App`)
* **Dependencias:** `SPEC-002` (rutas §2.6), `SPEC-003` (privacidad: minimización de datos), `SPEC-006` (cliente Supabase y patrón RLS + RPC)
* **Metodología:** TDD (Vitest + React Testing Library)

## 1. Objetivo y Alcance

El correo de confirmación que envía Make lleva un código QR. Al escanearlo se abre:

```
https://paseo-iglesia.vercel.app/inscripcion/{ID_REGISTRO}
```

La página muestra, **solo lectura**, las personas inscritas en ese registro y el estado del grupo. La usan:

1. el **inscrito**, para revisar su comprobante (quiénes van, si el pago está confirmado, quién usa el bus);
2. el **equipo organizador**, el día del paseo, para validar al grupo (cotejar nombre y RUT parcial con la cédula, ver pago y transporte).

`ID_REGISTRO` lo genera Make como un **UUID aleatorio**; todas las personas de una inscripción comparten el mismo valor. La página es pública: quien tenga el enlace ve el grupo. Por eso solo se expone lo necesario para validar (§3.2) y el enmascarado se hace en la base de datos.

**Fuera de alcance:** marcar `CHECK_IN` (lo define SPEC-008: login de organizador y panel de check-in en esta página), editar datos, generar el QR (lo hace Make, ver D-1) y buscar por RUT o nombre.

Los casos de prueba usan una serie propia: `RL-`.

---

## 2. Tabla `public.subscribers` (referencia)

Columnas en MAYÚSCULAS: en SQL van entre comillas dobles. Una fila por persona; clave primaria (`"ID_REGISTRO"`, `"RUT"`).

| Columna | Tipo | Notas |
| --- | --- | --- |
| `ID_REGISTRO` | text | UUID de la inscripción (PK) |
| `RUT` | text | PK |
| `ID_TRANSACCION_BANCARIA` | text | interno, no se expone |
| `NOMBRE_APELLIDO` | text | |
| `EDAD` | int8 | |
| `SEXO` | text | no se expone |
| `TELEFONO` | int8 | se expone solo el del contacto principal |
| `CORREO` | text | no se expone |
| `NECESITA_TRANSPORTE` | text | `Si` / `No` |
| `ESTADO_PAGO` | text | `PENDIENTE`, `APROBADO`, `APROBADO MANUAL`, `EXENTO` (inscripción eximida, SPEC-009) |
| `URL_CODIGO_QR` | text | interno, no se expone |
| `CONTACTO_PRINCIPAL` | text | `Si` / `No` |
| `FECHA_ACTUALIZACION` | text | interno, no se expone |
| `FECHA_INSCRIPCION` | text | `YYYY-MM-DD HH:mm`, hora de Chile (ej. `2026-12-15 00:58`) |
| `CHECK_IN` | bool | default `false` |

---

## 3. Supabase

### 3.1. Función `registration_by_id`

La SPA **no** lee `subscribers` directamente. RLS queda activo y sin policies para `anon`; el único acceso es esta función:

```sql
alter table public.subscribers enable row level security;

create or replace function public.registration_by_id(p_id text)
returns table (
  full_name       text,
  rut_masked      text,
  age             bigint,
  needs_transport boolean,
  is_principal    boolean,
  phone           bigint,
  payment_status  text,
  checked_in      boolean,
  registered_at   text
)
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select
      s.*,
      coalesce(upper(trim(s."CONTACTO_PRINCIPAL")) in ('SI', 'SÍ'), false) as principal,
      regexp_replace(s."RUT", '[^0-9kK]', '', 'g') as rut_clean
    from public.subscribers s
    where lower(trim(s."ID_REGISTRO")) = lower(trim(p_id))
  ),
  parts as (
    select
      b.*,
      left(b.rut_clean, length(b.rut_clean) - 1) as rut_body,
      upper(right(b.rut_clean, 1)) as rut_dv
    from base b
  )
  select
    p."NOMBRE_APELLIDO",
    case
      when length(p.rut_body) < 4 then '***-' || p.rut_dv
      else reverse(regexp_replace(reverse(left(p.rut_body, length(p.rut_body) - 3)), '(\d{3})(?=\d)', '\1.', 'g'))
           || '.***-' || p.rut_dv
    end,
    p."EDAD",
    coalesce(upper(trim(p."NECESITA_TRANSPORTE")) in ('SI', 'SÍ'), false),
    p.principal,
    case when p.principal then p."TELEFONO" end,
    upper(trim(p."ESTADO_PAGO")),
    coalesce(p."CHECK_IN", false),
    p."FECHA_INSCRIPCION"
  from parts p
  order by p.principal desc, p."NOMBRE_APELLIDO";
$$;

revoke execute on function public.registration_by_id(text) from public;
grant execute on function public.registration_by_id(text) to anon, authenticated;

notify pgrst, 'reload schema';
```

* `security definer` es necesario porque `anon` no tiene policy sobre la tabla. La función filtra por un único `ID_REGISTRO` y devuelve solo las columnas de §3.2.
* `CONTACTO_PRINCIPAL` o `NECESITA_TRANSPORTE` en `NULL` cuentan como `false` (`coalesce`): la SPA rechaza booleanos nulos, y una sola fila sucia haría fallar la página de todo el grupo.
* `notify pgrst, 'reload schema'` hace que la Data API vea la función de inmediato; sin eso la RPC responde `PGRST202` hasta que recarga sola.
* La comparación ignora mayúsculas y espacios alrededor del id: Make puede guardar el UUID en mayúsculas y el lector de QR no cambia la URL.
* Si el ID no existe devuelve 0 filas. No se distingue "no existe" de "no es tuyo".
* Ejemplos de enmascarado: `12.345.678-K` → `12.345.***-K`; `9876543-2` → `9.876.***-2`.

### 3.2. Datos expuestos

| Se expone | No se expone |
| --- | --- |
| Nombre completo, RUT enmascarado, edad, transporte (sí/no), si es contacto principal, teléfono **solo del contacto principal**, estado de pago, check-in, fecha de inscripción | RUT completo, sexo, correo, teléfono de los demás, ID de transacción bancaria, URL del QR, fecha de actualización |

Usa las mismas variables que SPEC-006: `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`.

---

## 4. Dominio (`src/domain/registrationLookup.ts`)

```ts
export interface RegisteredPerson {
  fullName: string
  rutMasked: string
  age: number | null
  needsTransport: boolean
  isPrincipal: boolean
  phone: string | null        // ya formateado "+56 9 XXXX XXXX" (o crudo si no es un móvil válido)
  paymentStatus: string       // valor crudo normalizado a mayúsculas
  checkedIn: boolean
  registeredAt: string        // crudo, como viene de la tabla
}

export type GroupPaymentStatus = 'confirmed' | 'pending'

/** UUID (8-4-4-4-12 hex), sin distinguir mayúsculas. */
export function isRegistrationId(value: string): boolean

/** 'confirmed' solo si hay al menos una persona y TODAS están en APROBADO, APROBADO MANUAL o EXENTO. */
export function groupPaymentStatus(people: RegisteredPerson[]): GroupPaymentStatus

/** "2026-12-15 00:58" → "15 dic 2026, 00:58". Si no calza el formato, devuelve la entrada intacta. */
export function formatRegistrationDate(value: string): string
```

* `EXENTO` (SPEC-009 D-2) cuenta como confirmado. Cualquier otro valor de `ESTADO_PAGO` distinto de `APROBADO` / `APROBADO MANUAL` (incluido uno desconocido o vacío) cuenta como pendiente.
* El teléfono se formatea con `formatPhone` de `phone.ts` a partir de `String(phone)` (`56912345678` → `+56 9 1234 5678`).
* La fecha no se convierte de zona horaria: se muestra tal como la guardó Make (hora de Chile). Meses abreviados en español: `ene feb mar abr may jun jul ago sept oct nov dic`.

---

## 5. Infraestructura

### 5.1. `src/infra/supabaseClient.ts`

Se extrae `getClient()` de `transportAvailability.ts` sin cambiar su comportamiento: cliente único, creado la primera vez, `persistSession: false`, `autoRefreshToken: false` (SPEC-008 §4.1 lo cambia a `true`), `null` si falta una variable. `fetchSeatsTaken` pasa a importarlo; sus tests (`U-43`, `U-44`) siguen pasando.

### 5.2. `src/infra/registrationLookup.ts`

```ts
export type RegistrationLookupResult =
  | { kind: 'found'; people: RegisteredPerson[] }
  | { kind: 'not_found' }
  | { kind: 'error' }

export async function fetchRegistration(id: string): Promise<RegistrationLookupResult>
```

* Llama a `supabase.rpc('registration_by_id', { p_id: id })` con un timeout de 5 s.
* Arreglo vacío → `not_found`. Arreglo con filas válidas → `found`, mapeadas a `RegisteredPerson`.
* Tolerancia de datos: `full_name`, `rut_masked`, `payment_status` y `registered_at` en `null` se mapean a `''` (`rut_masked` a `'***'`); `age` y `phone` aceptan `null`. Un booleano que no es booleano, o un texto que no es texto ni `null`, es forma inválida.
* Devuelve `error`, sin lanzar, si faltan las variables, si la RPC responde con `error`, si hay timeout o excepción, o si alguna fila no tiene la forma esperada (`full_name`/`rut_masked` no string, booleanos no booleanos, etc.).
* A diferencia de SPEC-006 **no** hay fail-open: sin datos no se muestra nada que parezca un comprobante.

---

## 6. Router y presentación

### 6.1. Router (`src/ui/router.ts`)

* `PATHS.registration(id)` → `/inscripcion/${encodeURIComponent(id)}`.
* `resolveRoute(pathname)` pasa a devolver `{ name: Route; registrationId?: string }`, con `Route` = `'home' | 'privacy' | 'terms' | 'registration' | 'unknown'`.
* `/inscripcion/<segmento>` (con o sin `/` final) → `{ name: 'registration', registrationId: <segmento decodificado> }`. `/inscripcion` o `/inscripcion/` sin segmento → `'unknown'` (redirige a inicio como hoy).
* `vercel.json` ya reescribe todas las rutas a `index.html`: no cambia.

### 6.2. `RegistrationLookupPage` (`src/components/RegistrationLookupPage.tsx`)

Recibe `registrationId`. Estados:

| Estado | Cuándo | Qué se ve |
| --- | --- | --- |
| Cargando | Al montar y al pulsar "Reintentar", mientras espera la RPC | Logo, título *"Tu inscripción al paseo"*, spinner (el mismo de `SubmittingOverlay`) con `role="status"` *"Cargando inscripción…"* y tarjetas esqueleto `aria-hidden` con la forma del resultado. `<main aria-busy="true">` mientras dura; animaciones solo con `motion-safe` |
| No encontrada | `isRegistrationId` es `false` (**sin llamar a la RPC**) o la RPC devuelve `not_found` | *"No encontramos esta inscripción. Revisa que el enlace o QR esté completo."* y un enlace *"Ir al registro"* a `/` |
| Error | `error` | `role="alert"` *"No pudimos cargar la inscripción."* y botón *"Reintentar"*, que vuelve a llamar a la RPC |
| Encontrada | `found` | Ver abajo |

Vista "Encontrada":

* Badge de pago del grupo: *"Pago confirmado"* (`confirmed`) o *"Pago en revisión"* (`pending`), con contraste AA usando los tokens existentes.
* *"Inscrito el {formatRegistrationDate(registeredAt)}"*, tomado del contacto principal (o de la primera fila si no hay principal), en `font-display`.
* *"Contacto principal: {nombre} · {teléfono}"*, con el teléfono como enlace `tel:`. Si no hay principal o no tiene teléfono, se omite el teléfono.
* Lista (`<ul>`) con una tarjeta por persona, el principal primero (orden que ya da la RPC):
  * nombre (y la etiqueta *"Contacto principal"* si corresponde);
  * *"RUT {rutMasked}"*;
  * *"{age} años"* (se omite si `age` es `null`);
  * *"Bus: Sí"* / *"Bus: No"*;
  * check-in: *"Ya ingresó"* / *"Sin ingreso"*.
* Pie con el enlace *"Ir al registro"*.

La página no auto-enfoca campos (no tiene) y el título es el `h1`. Usa solo clases Tailwind y los tokens de `src/index.css`.

### 6.3. `App.tsx`

* `route.name === 'registration'` → `<RegistrationLookupPage registrationId={route.registrationId} />`, keyed por el id para que cambiar de id vuelva a consultar.
* El `SiteFooter` se mantiene (enlaces legales en la misma pestaña, como en `/privacidad`).

### 6.4. Política de Privacidad (`src/content/legal/privacyPolicy.ts`)

La página expone datos personales a quien tenga el enlace, y la versión vigente (`2026-12-11`) no lo dice. Tampoco nombra a Supabase, que ya guarda las inscripciones (`subscribers`) y los asientos del bus (`transport`, SPEC-006). Se publica una **versión nueva**:

* `PRIVACY_VERSION` (en `organization.ts`) pasa a la fecha de publicación (`AAAA-MM-DD`). `TERMS_VERSION` no cambia. Las inscripciones nuevas registran la versión nueva en `consent.privacyVersion`.
* Sección `finalidades`, nuevo ítem después del de la entrada con código QR:
  > Mostrar el comprobante de la inscripción en la página que abre el código QR: el nombre, el RUT parcial, la edad, si usa el bus, el estado del pago y la asistencia de cada participante, y el teléfono del participante principal. Cualquiera que tenga el enlace o el código puede ver esa página, así que no lo compartas fuera de tu grupo.
* Sección `destinatarios`, nuevo ítem después del de Google Sheets:
  > Supabase (base de datos): guarda las inscripciones y los asientos del bus, y entrega los datos del comprobante que muestra la página del código QR.

---

## 7. Integración con Make

El escenario de Make, al generar el QR, debe codificar exactamente:

```
https://paseo-iglesia.vercel.app/inscripcion/{ID_REGISTRO}
```

con el mismo `ID_REGISTRO` (UUID) que guarda en todas las filas de `subscribers` de esa inscripción.

---

## 8. Decisiones abiertas

| ID | Decisión | Responsable | Propuesta |
| --- | --- | --- | --- |
| D-1 | Ajustar el módulo de QR de Make a la URL de §7 | Quien mantiene Make | Usar la URL de §7; probar con una inscripción `PRUEBA-` |
| D-2 | Marcar `CHECK_IN` desde la página | Producto | Resuelta en SPEC-008 (`check_in_registration` y `CheckInPanel`) |

---

## 9. Matriz de Casos de Prueba (TDD)

### 9.1. Dominio

| ID | Unidad | Escenario | Entrada | Resultado esperado |
| --- | --- | --- | --- | --- |
| `RL-01` | `isRegistrationId` | UUID válido | `"3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70"` y la misma en mayúsculas | `true` |
| `RL-02` | `isRegistrationId` | No es UUID | `""`, `"abc"`, `"REG-0001"`, UUID sin guiones, UUID con un carácter de más | `false` |
| `RL-03` | `groupPaymentStatus` | Todos aprobados | `APROBADO` + `APROBADO MANUAL` | `'confirmed'` |
| `RL-04` | `groupPaymentStatus` | Alguno pendiente o desconocido | `APROBADO` + `PENDIENTE`; `APROBADO` + `""`; `"OTRO"`; arreglo vacío | `'pending'` |
| `RL-05` | `formatRegistrationDate` | Formato de Make | `"2026-12-15 00:58"`; `"2026-09-03 14:05"` | `"15 dic 2026, 00:58"`; `"3 sept 2026, 14:05"` |
| `RL-06` | `formatRegistrationDate` | Formato inesperado | `""`, `"15/12/2026"`, `"2026-13-01 10:00"` | la entrada intacta |

### 9.2. Infraestructura

| ID | Unidad | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `RL-07` | `fetchRegistration` | RPC devuelve 2 filas válidas | Llama a `rpc('registration_by_id', { p_id })`; `found` con 2 `RegisteredPerson`; teléfono del principal formateado, `null` en el otro |
| `RL-08` | `fetchRegistration` | RPC devuelve `[]` | `not_found` |
| `RL-09` | `fetchRegistration` | Falta una variable; la RPC devuelve `error`; la RPC lanza; una fila con forma inválida | `error`, sin lanzar; sin variables no crea el cliente |
| `RL-10` | `fetchSeatsTaken` | Tras extraer `supabaseClient` | `U-43` y `U-44` siguen pasando sin cambios de comportamiento |

### 9.3. Router

| ID | Unidad | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `RL-11` | `resolveRoute` | `/inscripcion/<uuid>` y `/inscripcion/<uuid>/` | `{ name: 'registration', registrationId: '<uuid>' }` |
| `RL-12` | `resolveRoute` | `/inscripcion` y `/inscripcion/` | `{ name: 'unknown' }`; `/`, `/privacidad`, `/terminos` siguen igual |

### 9.4. UI

| ID | Componente / flujo | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `RL-13` | `RegistrationLookupPage` | Mientras carga (al montar y al reintentar) | Se ve *"Cargando inscripción…"* con `role="status"`; `main` tiene `aria-busy="true"` y vuelve a `"false"` al terminar; el esqueleto no expone `listitem` |
| `RL-14` | `RegistrationLookupPage` | `found`: principal + 2 adicionales, todos aprobados | *"Pago confirmado"*; lista de 3 con el principal primero y la etiqueta *"Contacto principal"*; RUT enmascarado; *"Bus: Sí"/"Bus: No"*; *"Sin ingreso"*; teléfono del principal con enlace `tel:` y ningún otro teléfono |
| `RL-15` | `RegistrationLookupPage` | `found` con una persona `PENDIENTE` y otra con `checkedIn: true` | *"Pago en revisión"*; *"Ya ingresó"* en esa persona |
| `RL-16` | `RegistrationLookupPage` | `not_found` | Mensaje de no encontrada y enlace *"Ir al registro"* a `/` |
| `RL-17` | `RegistrationLookupPage` | ID con formato inválido | Mensaje de no encontrada y `fetchRegistration` **no** se llama |
| `RL-18` | `RegistrationLookupPage` | `error`, luego "Reintentar" con `found` | Primero `role="alert"` y botón; al pulsarlo se llama de nuevo y se ve la lista |
| `RL-19` | `App` | Navegar a `/inscripcion/<uuid>` | Renderiza `RegistrationLookupPage` (no el wizard) y el pie legal |

### 9.5. Política de Privacidad (se agregan a SPEC-003)

| ID | Unidad | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `PV-28` | `privacyPolicy` | Página del QR (§6.4) | La sección `finalidades` menciona la página del código QR, el RUT parcial, el teléfono del participante principal y que no se comparta el enlace |
| `PV-29` | `privacyPolicy` | Supabase como destinatario | La sección `destinatarios` nombra a Supabase |
| `PV-06` | `privacyPolicy` | (sin cambios) | Siguen siendo 9 secciones en orden; la versión es `AAAA-MM-DD` |

---

## 10. Criterios de Aceptación

1. `pnpm test:run`, `pnpm lint` y `pnpm build` en verde.
2. El SQL de §3.1 está aplicado en Supabase. `select * from public.registration_by_id('<id de prueba>');` devuelve las filas con el RUT enmascarado y el teléfono solo en el principal; con la key publicable, `select * from subscribers` vía Data API no devuelve filas.
3. Verificación manual con una inscripción de prueba (`RUT` con prefijo `PRUEBA-`): el enlace `/inscripcion/{ID_REGISTRO}` muestra el grupo; un UUID inexistente muestra "No encontramos esta inscripción".
4. Make genera el QR con la URL de §7 (D-1).
5. La iglesia aprobó el texto nuevo de la Política (§6.4) antes de publicarla.

---

## 11. Cambios a otros specs

| Spec / archivo | Cambio |
| --- | --- |
| Especificación técnica (flujo de Make) | El QR codifica `/inscripcion/{ID_REGISTRO}` |
| SPEC-002 §2.6 (rutas) | Ruta `/inscripcion/:id` |
| SPEC-003 (§3 contenido, matriz) | Ítems nuevos en `finalidades` y `destinatarios` (§6.4); versión nueva de la Política; casos `PV-28` y `PV-29`; el criterio de aceptación pasa a `PV-01` a `PV-29` |
| SPEC-006 §4 | `getClient()` se mueve a `src/infra/supabaseClient.ts` |
| `CLAUDE.md` | SPEC-007, `registrationLookup.ts` (dominio e infra), `supabaseClient.ts`, ruta `/inscripcion/:id` |
