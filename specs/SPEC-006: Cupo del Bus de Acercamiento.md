# SPEC-006: Cupo del Bus de Acercamiento

* **Estado:** Implementado (SDD), v1. Pendientes externos: D-1 y D-2 (§7)
* **Capa:** Dominio (`src/domain/transport.ts`), contenido (`src/content/`), infraestructura (`src/infra/transportAvailability.ts`, Supabase) y presentación (`ParticipantStep`, `RegistrationWizard`)
* **Dependencias:** `SPEC-001` (validación del participante), `SPEC-002` (wizard), `SPEC-004` (Términos §6 Transporte), `SPEC-005` (convención de series de tests)
* **Metodología:** TDD (Vitest + React Testing Library)

## 1. Objetivo y Alcance

El bus de acercamiento tiene **65 asientos**. Los asientos ya tomados están en la tabla `public.transport` de Supabase (**1 fila = 1 asiento**). Cuando hay 65 o más filas:

1. en el step del participante, la opción **"Sí"** de "¿Viajará en el bus de acercamiento?" queda deshabilitada para quienes tienen **6 años o más** (o aún no tienen edad);
2. los **menores de 6 años** pueden seguir marcando "Sí": viajan en el asiento de su apoderado;
3. el banner de información y los Términos dicen que el límite es de 65 personas y que, si no hay asientos, los menores de 6 años van en el asiento de su apoderado.

El conteo se hace **una vez, al cargar el wizard**. No se restan los "Sí" que se van marcando en la misma inscripción.

**Fuera de alcance:** reservar asientos desde la SPA, escribir en `transport` (lo hace el flujo posterior al envío) y la actualización en tiempo real del conteo.

Los casos de prueba continúan las series existentes (`V-`, `U-`, `TC-`), como en SPEC-005.

---

## 2. Dominio (`src/domain/transport.ts`)

```ts
export const BUS_CAPACITY = 65
/** Edad máxima que puede viajar en el asiento de su apoderado cuando el bus está lleno. */
export const LAP_CHILD_MAX_AGE = 5
export const BUS_FULL_ERROR = 'El bus de acercamiento está lleno. Marca "No".'

/** `null` = no se pudo consultar: no se bloquea (fail-open, ver §4). */
export function isBusFull(seatsTaken: number | null): boolean
/** `false` solo si el bus está lleno y la persona no es menor de 6 años (o no tiene edad válida). */
export function canRequestTransport(age: number | null, busFull: boolean): boolean
```

`validateParticipant(p, otherRuts, { busFull })` (tercer parámetro opcional, por defecto `busFull: false`) agrega `errors.needsTransport = BUS_FULL_ERROR` cuando `needsTransport === true` y `canRequestTransport(p.age, busFull)` es `false`. Esto cubre el caso de alguien que marcó "Sí" siendo menor de 6 y después cambió la edad.

---

## 3. Supabase

La SPA **no** lee las filas de `transport` (traen datos personales). Llama a una función que devuelve solo el número:

```sql
alter table public.transport enable row level security;

create or replace function public.transport_seats_taken()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.transport;
$$;

revoke execute on function public.transport_seats_taken() from public;
grant execute on function public.transport_seats_taken() to anon, authenticated;
```

* `security definer` es necesario: con RLS activo y sin policies para `anon`, un `count(*)` con los permisos del que llama daría siempre 0. La función solo devuelve un número, no filas, y no recibe parámetros.
* `anon` no tiene policy de `SELECT` sobre `transport`, así que la tabla sigue cerrada a la Data API.

Variables (en `.env.local`, públicas en el bundle como todo `VITE_*`):

* `VITE_SUPABASE_URL`
* `VITE_SUPABASE_PUBLISHABLE_KEY` (key publicable `sb_publishable_…`; **nunca** la `service_role` / secret)

---

## 4. Infraestructura (`src/infra/transportAvailability.ts`)

```ts
export async function fetchSeatsTaken(): Promise<number | null>
```

* Llama a `supabase.rpc('transport_seats_taken')` con un timeout de 5 s.
* Devuelve `null`, sin lanzar, si faltan las variables de entorno, si hay error o si la respuesta no es un entero ≥ 0. En ese caso no se bloquea el "Sí" (**fail-open**): los Términos ya dicen que pedir transporte no garantiza un cupo, y la validación final la hace la organización.
* El cliente se crea solo la primera vez que se llama. Desde SPEC-008 §4.1 guarda la sesión de admin (`persistSession: true`, `autoRefreshToken: true`); sin sesión, las peticiones siguen saliendo como `anon`. Vive en `src/infra/supabaseClient.ts` (`getSupabaseClient`), compartido con la consulta de inscripción (SPEC-007 §5.1).

---

## 5. Presentación

* `RegistrationWizard` llama a `fetchSeatsTaken()` una vez al montarse, guarda el resultado y calcula `busFull = isBusFull(seatsTaken)`. Mientras no llega la respuesta, `busFull` es `false`. Pasa `busFull` a `ParticipantStep` y a `validateParticipant` (también en "Continuar al pago").
* `RadioGroup` acepta `disabled` por opción.
* `ParticipantStep`, con `busFull`:
  * si `canRequestTransport(age, true)` es `false`: la opción "Sí" queda `disabled` y se ve el hint *"El bus de acercamiento ya completó sus 65 asientos."*;
  * si es menor de 6: "Sí" sigue habilitado y se ve el hint *"El bus está lleno: un menor de 6 años viaja en el asiento de su apoderado."*.
* El hint está asociado al `fieldset` con `aria-describedby`.

---

## 6. Contenido

`TRANSPORT_RULES` (fuente única del banner y de los Términos §6) queda así:

1. `El bus de acercamiento tiene un límite de 65 personas.`
2. Salida única desde la iglesia… (sin cambios)
3. El regreso tampoco tiene paradas… (sin cambios)
4. La hora de salida se avisará… (sin cambios)
5. `Si no quedan asientos en el bus, los menores de 6 años viajan en el asiento de su apoderado.` (reemplaza la regla de los menores de 2 años en brazos)

Los números salen de `BUS_CAPACITY` y `LAP_CHILD_MAX_AGE + 1`. El primer párrafo de Términos §6 pasa a decir "Los cupos de transporte son limitados: el bus de acercamiento tiene un límite de 65 personas." (se mantiene `TC-12`). Se actualiza la huella de `TC-07` de la versión `2026-12-11`, que aún no se ha publicado.

---

## 7. Decisiones abiertas

| ID | Decisión | Responsable | Propuesta |
| --- | --- | --- | --- |
| D-1 | ¿Quién inserta en `transport` y cuándo (al recibir el webhook o al validar el pago)? | Quien mantiene Make | Al validar el pago, una fila por participante con `needsTransport: true` |
| D-2 | Carrera entre dos inscripciones con el bus casi lleno | Quien mantiene Make | Make revisa el conteo antes de insertar y avisa por correo si se pasó de 65 |

---

## 8. Matriz de Casos de Prueba (TDD)

### 8.1. Dominio (se agregan a SPEC-001 §6)

| ID | Módulo | Escenario | Entrada | Resultado esperado |
| --- | --- | --- | --- | --- |
| `V-31` | Transporte | Bus lleno | `isBusFull(64)` / `(65)` / `(70)` / `(null)` | `false` / `true` / `true` / `false` |
| `V-32` | Transporte | Quién puede pedir bus | `canRequestTransport(age, busFull)` con `(30,false)`, `(30,true)`, `(5,true)`, `(6,true)`, `(null,true)` | `true`, `false`, `true`, `false`, `false` |
| `V-33` | Participante | "Sí" con el bus lleno | 30 años, `needsTransport: true`, `{ busFull: true }` | `errors.needsTransport === BUS_FULL_ERROR`; con 4 años, sin error; sin opciones, sin error |

### 8.2. Infraestructura

| ID | Unidad | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `U-43` | `fetchSeatsTaken` | RPC responde `65` | Llama a `rpc('transport_seats_taken')` y devuelve `65` |
| `U-44` | `fetchSeatsTaken` | Falta una variable, la RPC devuelve `error` o un valor no entero | Devuelve `null` sin lanzar; sin variables no crea el cliente |

### 8.3. UI (se agregan a SPEC-002 §5)

| ID | Componente / flujo | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `U-45` | `RegistrationWizard` | `fetchSeatsTaken` devuelve `65`; principal de 35 años | La opción "Sí" está deshabilitada, "No" no, y se ve "ya completó sus 65 asientos" |
| `U-46` | `RegistrationWizard` | Bus lleno; adicional de 4 años | "Sí" habilitado y se ve "viaja en el asiento de su apoderado" |
| `U-47` | `RegistrationWizard` | `fetchSeatsTaken` devuelve `64` o `null` | "Sí" habilitado para un adulto |
| `U-01` | `EventInfoBanner` | (actualizado) | 5 reglas; incluye "límite de 65 personas" y "menores de 6 años viajan en el asiento de su apoderado" |

### 8.4. Términos (se agregan a SPEC-004 §5)

| ID | Unidad | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `TC-15` | `termsAndConditions` | Cupo del bus | La sección `transporte` menciona `${BUS_CAPACITY} personas` y la regla de los menores de 6 años |

---

## 9. Criterios de Aceptación

1. `pnpm test:run`, `pnpm lint` y `pnpm build` en verde.
2. El SQL de §3 está aplicado en Supabase y `select public.transport_seats_taken();` devuelve el conteo; con la key publicable, `select * from transport` vía Data API no devuelve filas.
3. Verificación manual: con ≥ 65 filas, un adulto no puede marcar "Sí" y un niño de 4 años sí.

---

## 10. Cambios a otros specs

| Spec / archivo | Cambio |
| --- | --- |
| Especificación técnica (reglas de transporte) | Límite de 65 personas; menores de 6 en el asiento del apoderado (reemplaza a menores de 2 en brazos) |
| SPEC-001 §6 | Filas de §8.1 |
| SPEC-002 (banner y §5) | Reglas nuevas; filas de §8.2 y §8.3 |
| SPEC-004 (§6 Transporte, §5) | Párrafo del límite y regla nueva; `TC-15` |
| `CLAUDE.md` | SPEC-006, `transport.ts`, `transportAvailability.ts` y las variables de Supabase |
