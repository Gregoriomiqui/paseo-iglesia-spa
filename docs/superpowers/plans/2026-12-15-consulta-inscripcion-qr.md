# Consulta de Inscripción por QR — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una página pública de solo lectura en `/inscripcion/{ID_REGISTRO}` que muestra a las personas de una inscripción (leídas de Supabase vía RPC) y la versión nueva de la Política de Privacidad que la declara.

**Architecture:** Capas existentes: dominio puro (`registrationLookup.ts`: validación de UUID, estado de pago del grupo, formato de fecha) → infra (`supabaseClient.ts` compartido + `fetchRegistration` que llama a la RPC `registration_by_id` y devuelve una unión discriminada) → router (`/inscripcion/:id`) → componente `RegistrationLookupPage` montado por `App`. El enmascarado de datos vive en SQL (SPEC-007 §3.1), no en la SPA.

**Tech Stack:** React 19, TypeScript 6, Vite 8, Tailwind CSS v4, `@supabase/supabase-js` 2, Vitest 5 + React Testing Library + user-event, pnpm.

**Spec:** `specs/SPEC-007: Consulta de Inscripción por QR.md`

## Global Constraints

- Identificadores de código en inglés; textos visibles y descripciones de tests en español.
- Cada test empieza con su ID de matriz: `it('RL-07: …')`, `it('PV-28: …')`.
- Vitest sin `globals`: importar `describe`, `it`, `expect`, `vi` desde `vitest`.
- TS: `import type` para imports de tipo (`verbatimModuleSyntax`); sin `enum`/`namespace`; sin variables ni parámetros sin usar.
- `react-refresh`: los archivos de componentes exportan solo componentes; tipos/constantes compartidos van en módulos aparte.
- Capas: components → infra → domain; `domain/` sin React ni DOM; `content/` no importa de `components/`.
- Estilos solo con clases Tailwind y los tokens de `src/index.css` (`ink`, `muted`, `mist`, `line`, `brand`, `brand-dark`, `lagoon`, `ocean`, `error`, `font-display`). Contraste WCAG AA.
- RPC: `registration_by_id`, parámetro `p_id`, timeout 5 s. Variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` (nunca `service_role`).
- Ruta: `/inscripcion/{id}`. URL del QR: `https://paseo-iglesia.vercel.app/inscripcion/{ID_REGISTRO}`.
- Estados de pago aprobados: exactamente `APROBADO` y `APROBADO MANUAL` (comparados tras `trim` + mayúsculas). Cualquier otro → pendiente.
- Textos: título *"Tu inscripción al paseo"*; *"Cargando inscripción…"*; *"Pago confirmado"* / *"Pago en revisión"*; *"Ya ingresó"* / *"Sin ingreso"*; *"No encontramos esta inscripción. Revisa que el enlace o QR esté completo."*; *"Ir al registro"*; *"No pudimos cargar la inscripción."*; *"Reintentar"*; *"Contacto principal"*.
- Fecha: `"2026-12-15 00:58"` → `"15 dic 2026, 00:58"`, sin convertir zona horaria. Meses: `ene feb mar abr may jun jul ago sept oct nov dic`.

## Review Focus

1. **URL mal codificada** (`/inscripcion/%E0%A4%A`): `decodeURIComponent` lanza; se espera "no encontrada", no una pantalla en blanco → test en Task 3.
2. **La respuesta llega después de salir de la página o de cambiar de id**: no debe pisar el estado de la página nueva ni avisar de un `setState` sobre un componente desmontado → test en Task 4 (respuesta tardía tras desmontar).
3. **Inscripción sin contacto principal** (dato sucio en la tabla): se espera ver la lista igual, con la fecha de la primera fila y sin teléfono → test en Task 4.
4. **Fila con valores nulos** (RUT, fecha o estado vacíos en Sheets/Supabase): se espera mostrar la persona con `***` / fecha omitida en vez de fallar toda la página → test en Task 2.
5. **UUID guardado o escaneado en mayúsculas**: debe encontrar la inscripción. La SPA acepta mayúsculas y el SQL compara con `lower(trim())`; un id con espacios en la URL se trata como inválido → test en Task 1 (`RL-01` con mayúsculas, `RL-02` con espacio) y verificación manual en Task 7 (`upper('<uuid>')`).

---

### Task 0: Rama de trabajo

- [ ] **Step 1: Crear la rama desde `main` actualizado**

```bash
cd /Users/josemiquilena/Programacion/personal/paseo-iglesia-spa
git status --short   # solo debe aparecer la spec y este plan
git switch main && git pull --ff-only
git switch -c feat/consulta-inscripcion-qr
```

Si `feat/legal-privacidad-terminos` no está mergeada en `main`, preguntar al usuario desde qué rama partir antes de seguir.

- [ ] **Step 2: Commit de la spec y el plan**

```bash
git add "specs/SPEC-007: Consulta de Inscripción por QR.md" docs/superpowers/plans/2026-12-15-consulta-inscripcion-qr.md
git commit -m "docs: add SPEC-007 registration lookup by QR and its plan"
```

---

### Task 1: Dominio `registrationLookup`

**Files:**
- Create: `src/domain/registrationLookup.ts`
- Test: `src/domain/registrationLookup.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces:
  ```ts
  export interface RegisteredPerson { fullName: string; rutMasked: string; age: number | null; needsTransport: boolean; isPrincipal: boolean; phone: string | null; paymentStatus: string; checkedIn: boolean; registeredAt: string }
  export type GroupPaymentStatus = 'confirmed' | 'pending'
  export function isRegistrationId(value: string): boolean
  export function groupPaymentStatus(people: RegisteredPerson[]): GroupPaymentStatus
  export function formatRegistrationDate(value: string): string
  export function makeRegisteredPerson(overrides?: Partial<RegisteredPerson>): RegisteredPerson  // fixture, en testUtils.ts
  ```

- [ ] **Step 1: Agregar el fixture a `src/domain/testUtils.ts`** (al final del archivo; también lo usan Tasks 2 y 4)

```ts
import type { RegisteredPerson } from './registrationLookup'

export function makeRegisteredPerson(overrides: Partial<RegisteredPerson> = {}): RegisteredPerson {
  return {
    fullName: 'Ana Pérez',
    rutMasked: '12.345.***-K',
    age: 34,
    needsTransport: true,
    isPrincipal: true,
    phone: '+56 9 1234 5678',
    paymentStatus: 'APROBADO',
    checkedIn: false,
    registeredAt: '2026-12-15 00:58',
    ...overrides,
  }
}
```

(Si `testUtils.ts` ya tiene un bloque de imports, mover el `import type` arriba con los demás.)

- [ ] **Step 2: Escribir los tests que fallan** en `src/domain/registrationLookup.test.ts`

```ts
import { describe, expect, it } from 'vitest'
import { formatRegistrationDate, groupPaymentStatus, isRegistrationId } from './registrationLookup'
import { makeRegisteredPerson } from './testUtils'

const UUID = '3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70'

describe('isRegistrationId', () => {
  it('RL-01: acepta un UUID, también en mayúsculas', () => {
    expect(isRegistrationId(UUID)).toBe(true)
    expect(isRegistrationId(UUID.toUpperCase())).toBe(true)
  })

  it('RL-02: rechaza lo que no es un UUID', () => {
    for (const value of ['', 'abc', 'REG-0001', UUID.replaceAll('-', ''), `${UUID}0`, ` ${UUID}`, 'g'.repeat(8) + UUID.slice(8)]) {
      expect(isRegistrationId(value), value).toBe(false)
    }
  })
})

describe('groupPaymentStatus', () => {
  it('RL-03: confirmado si todos están en APROBADO o APROBADO MANUAL', () => {
    const people = [
      makeRegisteredPerson({ paymentStatus: 'APROBADO' }),
      makeRegisteredPerson({ paymentStatus: 'APROBADO MANUAL', isPrincipal: false }),
      makeRegisteredPerson({ paymentStatus: ' aprobado ', isPrincipal: false }),
    ]
    expect(groupPaymentStatus(people)).toBe('confirmed')
  })

  it('RL-04: pendiente si alguno no está aprobado, si el valor es desconocido o si no hay personas', () => {
    const approved = makeRegisteredPerson({ paymentStatus: 'APROBADO' })
    expect(groupPaymentStatus([approved, makeRegisteredPerson({ paymentStatus: 'PENDIENTE' })])).toBe('pending')
    expect(groupPaymentStatus([approved, makeRegisteredPerson({ paymentStatus: '' })])).toBe('pending')
    expect(groupPaymentStatus([makeRegisteredPerson({ paymentStatus: 'OTRO' })])).toBe('pending')
    expect(groupPaymentStatus([])).toBe('pending')
  })
})

describe('formatRegistrationDate', () => {
  it('RL-05: formatea la fecha de Make sin cambiar la hora', () => {
    expect(formatRegistrationDate('2026-12-15 00:58')).toBe('15 dic 2026, 00:58')
    expect(formatRegistrationDate('2026-09-03 14:05')).toBe('3 sept 2026, 14:05')
  })

  it('RL-06: devuelve la entrada intacta si el formato no calza', () => {
    for (const value of ['', '15/12/2026', '2026-13-01 10:00', '2026-12-32 10:00', '2026-12-15 24:00', '2026-12-15']) {
      expect(formatRegistrationDate(value), value).toBe(value)
    }
  })
})
```

- [ ] **Step 3: Correr y verificar que falla**

Run: `pnpm exec vitest run src/domain/registrationLookup.test.ts`
Expected: FAIL, no se puede resolver `./registrationLookup`.

- [ ] **Step 4: Implementar** `src/domain/registrationLookup.ts`

```ts
/** Persona de una inscripción, tal como la muestra la página del QR (SPEC-007 §4). */
export interface RegisteredPerson {
  fullName: string
  rutMasked: string
  age: number | null
  needsTransport: boolean
  isPrincipal: boolean
  /** "+56 9 XXXX XXXX", o el valor crudo si no es un móvil válido; `null` si no es el contacto principal. */
  phone: string | null
  /** Valor de `ESTADO_PAGO` en mayúsculas. */
  paymentStatus: string
  checkedIn: boolean
  /** `FECHA_INSCRIPCION` tal como viene de la tabla. */
  registeredAt: string
}

export type GroupPaymentStatus = 'confirmed' | 'pending'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const APPROVED = new Set(['APROBADO', 'APROBADO MANUAL'])
const MAKE_DATE = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic']

export function isRegistrationId(value: string): boolean {
  return UUID.test(value)
}

export function groupPaymentStatus(people: RegisteredPerson[]): GroupPaymentStatus {
  const allApproved = people.length > 0 && people.every((p) => APPROVED.has(p.paymentStatus.trim().toUpperCase()))
  return allApproved ? 'confirmed' : 'pending'
}

/** "2026-12-15 00:58" → "15 dic 2026, 00:58" (hora de Chile, sin convertir). */
export function formatRegistrationDate(value: string): string {
  const match = MAKE_DATE.exec(value)
  if (!match) return value
  const [, year, month, day, hour, minute] = match
  const m = Number(month)
  const d = Number(day)
  if (m < 1 || m > 12 || d < 1 || d > 31 || Number(hour) > 23 || Number(minute) > 59) return value
  return `${d} ${MONTHS[m - 1]} ${year}, ${hour}:${minute}`
}
```

- [ ] **Step 5: Correr y verificar que pasa**

Run: `pnpm exec vitest run src/domain/registrationLookup.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 6: Commit**

```bash
git add src/domain/registrationLookup.ts src/domain/registrationLookup.test.ts src/domain/testUtils.ts
git commit -m "feat: add registration lookup domain (id, group payment status, date)"
```

---

### Task 2: Cliente Supabase compartido y `fetchRegistration`

**Files:**
- Create: `src/infra/supabaseClient.ts`
- Modify: `src/infra/transportAvailability.ts:1-14` (quitar `getClient` local, importarlo)
- Create: `src/infra/registrationLookup.ts`
- Test: `src/infra/registrationLookup.test.ts`
- Test (sin cambios, debe seguir verde): `src/infra/transportAvailability.test.ts`

**Interfaces:**
- Consumes: `RegisteredPerson` de `src/domain/registrationLookup.ts`; `formatPhone(phone: string): string` de `src/domain/phone.ts`.
- Produces:
  ```ts
  // src/infra/supabaseClient.ts
  export function getSupabaseClient(): SupabaseClient | null
  // src/infra/registrationLookup.ts
  export type RegistrationLookupResult = { kind: 'found'; people: RegisteredPerson[] } | { kind: 'not_found' } | { kind: 'error' }
  export async function fetchRegistration(id: string): Promise<RegistrationLookupResult>
  ```

- [ ] **Step 1: Extraer el cliente** — crear `src/infra/supabaseClient.ts`

```ts
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | null = null

/** Cliente único con la key publicable, sin sesión. `null` si falta una variable (SPEC-006 §4, SPEC-007 §5.1). */
export function getSupabaseClient(): SupabaseClient | null {
  if (client) return client
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return null
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  return client
}
```

- [ ] **Step 2: Usarlo en `src/infra/transportAvailability.ts`** — reemplazar las líneas 1-14 (import de `createClient`, `let client`, función `getClient`) por:

```ts
import { getSupabaseClient } from './supabaseClient'

const TIMEOUT_MS = 5_000
```

y dentro de `fetchSeatsTaken` cambiar `const supabase = getClient()` por `const supabase = getSupabaseClient()`.

- [ ] **Step 3: Verificar que el refactor no rompe nada (RL-10)**

Run: `pnpm exec vitest run src/infra/transportAvailability.test.ts`
Expected: PASS (`U-43`, `U-44` ×2). El `vi.resetModules()` del test también resetea `supabaseClient`, así que el caché del cliente sigue aislado por test.

- [ ] **Step 4: Escribir los tests que fallan** en `src/infra/registrationLookup.test.ts`

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { rpc, abortSignal, createClient } = vi.hoisted(() => {
  const rpc = vi.fn()
  return { rpc, abortSignal: vi.fn(), createClient: vi.fn(() => ({ rpc })) }
})

vi.mock('@supabase/supabase-js', () => ({ createClient }))

const ID = '3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70'

async function load() {
  vi.resetModules()
  return import('./registrationLookup')
}

function respondWith(result: { data: unknown; error: unknown }) {
  abortSignal.mockResolvedValue(result)
  rpc.mockReturnValue({ abortSignal })
}

function row(overrides: Record<string, unknown> = {}) {
  return {
    full_name: 'Ana Pérez',
    rut_masked: '12.345.***-K',
    age: 34,
    needs_transport: true,
    is_principal: true,
    phone: 56912345678,
    payment_status: 'APROBADO',
    checked_in: false,
    registered_at: '2026-12-15 00:58',
    ...overrides,
  }
}

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://proyecto.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_prueba')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

describe('fetchRegistration', () => {
  it('RL-07: mapea las filas de registration_by_id a personas', async () => {
    respondWith({
      data: [row(), row({ full_name: 'Luis Pérez', is_principal: false, phone: null, age: 4, needs_transport: false })],
      error: null,
    })
    const { fetchRegistration } = await load()

    const result = await fetchRegistration(ID)

    expect(rpc).toHaveBeenCalledWith('registration_by_id', { p_id: ID })
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal))
    expect(result).toEqual({
      kind: 'found',
      people: [
        {
          fullName: 'Ana Pérez',
          rutMasked: '12.345.***-K',
          age: 34,
          needsTransport: true,
          isPrincipal: true,
          phone: '+56 9 1234 5678',
          paymentStatus: 'APROBADO',
          checkedIn: false,
          registeredAt: '2026-12-15 00:58',
        },
        {
          fullName: 'Luis Pérez',
          rutMasked: '12.345.***-K',
          age: 4,
          needsTransport: false,
          isPrincipal: false,
          phone: null,
          paymentStatus: 'APROBADO',
          checkedIn: false,
          registeredAt: '2026-12-15 00:58',
        },
      ],
    })
  })

  it('RL-07: tolera textos nulos en una fila', async () => {
    respondWith({
      data: [row({ full_name: null, rut_masked: null, payment_status: null, registered_at: null, age: null })],
      error: null,
    })
    const { fetchRegistration } = await load()

    const result = await fetchRegistration(ID)

    expect(result).toMatchObject({
      kind: 'found',
      people: [{ fullName: '', rutMasked: '***', paymentStatus: '', registeredAt: '', age: null }],
    })
  })

  it('RL-08: sin filas devuelve not_found', async () => {
    respondWith({ data: [], error: null })
    const { fetchRegistration } = await load()

    await expect(fetchRegistration(ID)).resolves.toEqual({ kind: 'not_found' })
  })

  it('RL-09: sin variables de entorno devuelve error y no crea el cliente', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    const { fetchRegistration } = await load()

    await expect(fetchRegistration(ID)).resolves.toEqual({ kind: 'error' })
    expect(createClient).not.toHaveBeenCalled()
  })

  it('RL-09: error de la RPC, excepción o filas con forma inválida devuelven error', async () => {
    const { fetchRegistration } = await load()

    respondWith({ data: null, error: { message: 'permission denied' } })
    await expect(fetchRegistration(ID)).resolves.toEqual({ kind: 'error' })

    respondWith({ data: { full_name: 'Ana' }, error: null })
    await expect(fetchRegistration(ID)).resolves.toEqual({ kind: 'error' })

    respondWith({ data: [row({ is_principal: 'Si' })], error: null })
    await expect(fetchRegistration(ID)).resolves.toEqual({ kind: 'error' })

    respondWith({ data: [row({ full_name: 42 })], error: null })
    await expect(fetchRegistration(ID)).resolves.toEqual({ kind: 'error' })

    respondWith({ data: [row({ age: '34' })], error: null })
    await expect(fetchRegistration(ID)).resolves.toEqual({ kind: 'error' })

    abortSignal.mockRejectedValue(new DOMException('timeout', 'TimeoutError'))
    await expect(fetchRegistration(ID)).resolves.toEqual({ kind: 'error' })
  })
})
```

- [ ] **Step 5: Correr y verificar que falla**

Run: `pnpm exec vitest run src/infra/registrationLookup.test.ts`
Expected: FAIL, no se puede resolver `./registrationLookup`.

- [ ] **Step 6: Implementar** `src/infra/registrationLookup.ts`

```ts
import { formatPhone } from '../domain/phone'
import type { RegisteredPerson } from '../domain/registrationLookup'
import { getSupabaseClient } from './supabaseClient'

const TIMEOUT_MS = 5_000

export type RegistrationLookupResult =
  | { kind: 'found'; people: RegisteredPerson[] }
  | { kind: 'not_found' }
  | { kind: 'error' }

const isText = (v: unknown): v is string | null => v === null || typeof v === 'string'
const isNumberOrNull = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isFinite(v))

function toPerson(row: unknown): RegisteredPerson | null {
  if (typeof row !== 'object' || row === null) return null
  const r = row as Record<string, unknown>
  if (
    !isText(r.full_name) ||
    !isText(r.rut_masked) ||
    !isText(r.payment_status) ||
    !isText(r.registered_at) ||
    !isNumberOrNull(r.age) ||
    !isNumberOrNull(r.phone) ||
    typeof r.needs_transport !== 'boolean' ||
    typeof r.is_principal !== 'boolean' ||
    typeof r.checked_in !== 'boolean'
  ) {
    return null
  }
  return {
    fullName: r.full_name ?? '',
    rutMasked: r.rut_masked ?? '***',
    age: r.age,
    needsTransport: r.needs_transport,
    isPrincipal: r.is_principal,
    phone: r.phone === null ? null : formatPhone(String(r.phone)),
    paymentStatus: r.payment_status ?? '',
    checkedIn: r.checked_in,
    registeredAt: r.registered_at ?? '',
  }
}

/** Personas de la inscripción `id`, vía la función `registration_by_id` (SPEC-007 §5.2). Nunca lanza. */
export async function fetchRegistration(id: string): Promise<RegistrationLookupResult> {
  const supabase = getSupabaseClient()
  if (!supabase) return { kind: 'error' }
  try {
    const { data, error } = await supabase
      .rpc('registration_by_id', { p_id: id })
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
    if (error || !Array.isArray(data)) return { kind: 'error' }
    if (data.length === 0) return { kind: 'not_found' }
    const people = data.map(toPerson)
    if (people.some((p) => p === null)) return { kind: 'error' }
    return { kind: 'found', people: people as RegisteredPerson[] }
  } catch {
    return { kind: 'error' }
  }
}
```

- [ ] **Step 7: Correr y verificar que pasa**

Run: `pnpm exec vitest run src/infra`
Expected: PASS (todos los de `registrationLookup`, `transportAvailability`, `submitRegistration`, `compressVoucher`).

- [ ] **Step 8: Commit**

```bash
git add src/infra/supabaseClient.ts src/infra/transportAvailability.ts src/infra/registrationLookup.ts src/infra/registrationLookup.test.ts
git commit -m "feat: fetch registration from Supabase RPC and share the client"
```

---

### Task 3: Ruta `/inscripcion/:id`

**Files:**
- Modify: `src/ui/router.ts:3-15`
- Modify: `src/App.tsx:45-48` (solo lo necesario para compilar con la nueva forma de `resolveRoute`; la página se monta en Task 5)
- Test: `src/ui/router.test.ts` (nuevo)

**Interfaces:**
- Consumes: nada.
- Produces:
  ```ts
  export const PATHS: { home: '/'; privacy: '/privacidad'; terms: '/terminos'; registration: (id: string) => string }
  export type RouteName = 'home' | 'privacy' | 'terms' | 'registration' | 'unknown'
  export interface Route { name: RouteName; registrationId?: string }
  export function resolveRoute(pathname: string): Route
  ```

- [ ] **Step 1: Escribir los tests que fallan** en `src/ui/router.test.ts`

```ts
import { describe, expect, it } from 'vitest'
import { PATHS, resolveRoute } from './router'

const UUID = '3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70'

describe('resolveRoute', () => {
  it('RL-11: /inscripcion/<id> resuelve la ruta de inscripción, con o sin / final', () => {
    expect(resolveRoute(`/inscripcion/${UUID}`)).toEqual({ name: 'registration', registrationId: UUID })
    expect(resolveRoute(`/inscripcion/${UUID}/`)).toEqual({ name: 'registration', registrationId: UUID })
    expect(resolveRoute('/inscripcion/caf%C3%A9')).toEqual({ name: 'registration', registrationId: 'café' })
    expect(PATHS.registration(UUID)).toBe(`/inscripcion/${UUID}`)
  })

  it('RL-11: un segmento mal codificado no lanza y queda como id inválido', () => {
    expect(resolveRoute('/inscripcion/%E0%A4%A')).toEqual({ name: 'registration', registrationId: '' })
  })

  it('RL-12: /inscripcion sin id es desconocida y las demás rutas no cambian', () => {
    expect(resolveRoute('/inscripcion')).toEqual({ name: 'unknown' })
    expect(resolveRoute('/inscripcion/')).toEqual({ name: 'unknown' })
    expect(resolveRoute(`/inscripcion/${UUID}/extra`)).toEqual({ name: 'unknown' })
    expect(resolveRoute('/')).toEqual({ name: 'home' })
    expect(resolveRoute('/privacidad')).toEqual({ name: 'privacy' })
    expect(resolveRoute('/terminos/')).toEqual({ name: 'terms' })
    expect(resolveRoute('/otra')).toEqual({ name: 'unknown' })
  })
})
```

- [ ] **Step 2: Correr y verificar que falla**

Run: `pnpm exec vitest run src/ui/router.test.ts`
Expected: FAIL (`resolveRoute` devuelve strings; `PATHS.registration` no existe).

- [ ] **Step 3: Implementar** — reemplazar las líneas 3-15 de `src/ui/router.ts` por:

```ts
export const PATHS = {
  home: '/',
  privacy: '/privacidad',
  terms: '/terminos',
  registration: (id: string) => `/inscripcion/${encodeURIComponent(id)}`,
} as const

export type RouteName = 'home' | 'privacy' | 'terms' | 'registration' | 'unknown'
export interface Route {
  name: RouteName
  /** Solo en `registration`: el segmento decodificado ('' si no se pudo decodificar). */
  registrationId?: string
}

const NAVIGATE_EVENT = 'app:navigate'
const REGISTRATION = /^\/inscripcion\/([^/]+)$/

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return ''
  }
}

export function resolveRoute(pathname: string): Route {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (path === PATHS.home) return { name: 'home' }
  if (path === PATHS.privacy) return { name: 'privacy' }
  if (path === PATHS.terms) return { name: 'terms' }
  const registration = REGISTRATION.exec(path)
  if (registration) return { name: 'registration', registrationId: decodeSegment(registration[1]) }
  return { name: 'unknown' }
}
```

(Eliminar la línea `const NAVIGATE_EVENT = 'app:navigate'` original para no duplicarla.)

- [ ] **Step 4: Ajustar `src/App.tsx`** para la nueva forma. En `App()`:

```tsx
  const route = resolveRoute(usePathname())

  useEffect(() => {
    if (route.name === 'unknown') navigate(PATHS.home, { replace: true })
  }, [route.name])
```

y en el JSX cambiar cada `route === 'x'` por `route.name === 'x'` (`privacy`, `terms`, `home`, `unknown`, también en el `openInNewTab` del `SiteFooter`).

- [ ] **Step 5: Correr y verificar que pasa**

Run: `pnpm exec vitest run src/ui/router.test.ts src/App.test.tsx`
Expected: PASS (los `PV-21`…`PV-25` de `App.test.tsx` siguen verdes).

- [ ] **Step 6: Commit**

```bash
git add src/ui/router.ts src/ui/router.test.ts src/App.tsx
git commit -m "feat: add /inscripcion/:id route"
```

---

### Task 4: `RegistrationLookupPage`

**Files:**
- Create: `src/components/RegistrationLookupPage.tsx`
- Test: `src/components/RegistrationLookupPage.test.tsx`

**Interfaces:**
- Consumes: `fetchRegistration(id): Promise<RegistrationLookupResult>` (Task 2); `isRegistrationId`, `groupPaymentStatus`, `formatRegistrationDate`, `RegisteredPerson` (Task 1); `makeRegisteredPerson` (Task 1, `testUtils`); `PATHS`, `navigate` (Task 3); `primaryButton` de `src/ui/styles.ts`.
- Produces: `export function RegistrationLookupPage({ registrationId }: { registrationId: string }): JSX.Element`

- [ ] **Step 1: Escribir los tests que fallan** en `src/components/RegistrationLookupPage.test.tsx`

```tsx
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeRegisteredPerson } from '../domain/testUtils'
import type { RegistrationLookupResult } from '../infra/registrationLookup'
import { RegistrationLookupPage } from './RegistrationLookupPage'

const { fetchRegistration } = vi.hoisted(() => ({ fetchRegistration: vi.fn() }))
vi.mock('../infra/registrationLookup', () => ({ fetchRegistration }))

const ID = '3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70'

const group: RegistrationLookupResult = {
  kind: 'found',
  people: [
    makeRegisteredPerson(),
    makeRegisteredPerson({ fullName: 'Luis Pérez', isPrincipal: false, phone: null, age: 4, needsTransport: false, rutMasked: '25.111.***-3' }),
    makeRegisteredPerson({ fullName: 'Marta Soto', isPrincipal: false, phone: null, paymentStatus: 'APROBADO MANUAL' }),
  ],
}

beforeEach(() => {
  fetchRegistration.mockResolvedValue(group)
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('RegistrationLookupPage', () => {
  it('RL-13: muestra el estado de carga mientras consulta', () => {
    fetchRegistration.mockReturnValue(new Promise(() => {}))
    render(<RegistrationLookupPage registrationId={ID} />)

    expect(screen.getByRole('heading', { level: 1, name: 'Tu inscripción al paseo' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Cargando inscripción…')
    expect(fetchRegistration).toHaveBeenCalledWith(ID)
  })

  it('RL-14: muestra el grupo con el principal primero y solo su teléfono', async () => {
    render(<RegistrationLookupPage registrationId={ID} />)

    expect(await screen.findByText('Pago confirmado')).toBeInTheDocument()
    expect(screen.getByText(/15 dic 2026, 00:58/)).toBeInTheDocument()

    const items = within(screen.getByRole('list', { name: 'Personas inscritas' })).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('Ana Pérez')
    expect(items[0]).toHaveTextContent('Contacto principal')
    expect(items[1]).toHaveTextContent('RUT 25.111.***-3')
    expect(items[1]).toHaveTextContent('4 años')
    expect(items[1]).toHaveTextContent('Bus: No')
    expect(items[0]).toHaveTextContent('Bus: Sí')
    expect(items[1]).not.toHaveTextContent('Contacto principal')
    for (const item of items) expect(item).toHaveTextContent('Sin ingreso')

    const phoneLinks = screen.getAllByRole('link', { name: /\+56 9/ })
    expect(phoneLinks).toHaveLength(1)
    expect(phoneLinks[0]).toHaveAttribute('href', 'tel:+56912345678')
  })

  it('RL-15: pago en revisión si alguien está pendiente; muestra quién ya ingresó', async () => {
    fetchRegistration.mockResolvedValue({
      kind: 'found',
      people: [makeRegisteredPerson({ checkedIn: true }), makeRegisteredPerson({ fullName: 'Luis Pérez', isPrincipal: false, phone: null, paymentStatus: 'PENDIENTE' })],
    })
    render(<RegistrationLookupPage registrationId={ID} />)

    expect(await screen.findByText('Pago en revisión')).toBeInTheDocument()
    const items = screen.getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Ya ingresó')
    expect(items[1]).toHaveTextContent('Sin ingreso')
  })

  it('RL-15: sin contacto principal muestra la lista igual, sin teléfono', async () => {
    fetchRegistration.mockResolvedValue({
      kind: 'found',
      people: [makeRegisteredPerson({ isPrincipal: false, phone: null, registeredAt: '2026-12-14 10:00' })],
    })
    render(<RegistrationLookupPage registrationId={ID} />)

    expect(await screen.findByText(/14 dic 2026, 10:00/)).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(screen.queryByRole('link', { name: /\+56/ })).not.toBeInTheDocument()
  })

  it('RL-16: inscripción inexistente muestra el mensaje y el enlace al registro', async () => {
    fetchRegistration.mockResolvedValue({ kind: 'not_found' })
    render(<RegistrationLookupPage registrationId={ID} />)

    expect(await screen.findByText('No encontramos esta inscripción. Revisa que el enlace o QR esté completo.')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Ir al registro' })[0]).toHaveAttribute('href', '/')
  })

  it('RL-17: un id con formato inválido no consulta', () => {
    render(<RegistrationLookupPage registrationId="REG-0001" />)

    expect(screen.getByText('No encontramos esta inscripción. Revisa que el enlace o QR esté completo.')).toBeInTheDocument()
    expect(fetchRegistration).not.toHaveBeenCalled()
  })

  it('RL-18: ante un error permite reintentar', async () => {
    const user = userEvent.setup()
    fetchRegistration.mockResolvedValueOnce({ kind: 'error' })
    render(<RegistrationLookupPage registrationId={ID} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar la inscripción.')
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByText('Pago confirmado')).toBeInTheDocument()
    expect(fetchRegistration).toHaveBeenCalledTimes(2)
  })

  it('RL-18: una respuesta que llega tras desmontar no hace nada', async () => {
    let resolve: (r: RegistrationLookupResult) => void = () => {}
    fetchRegistration.mockReturnValue(new Promise((r) => (resolve = r)))
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { unmount } = render(<RegistrationLookupPage registrationId={ID} />)

    unmount()
    await act(async () => resolve(group))

    expect(errorSpy).not.toHaveBeenCalled()
    errorSpy.mockRestore()
  })
})
```

- [ ] **Step 2: Correr y verificar que falla**

Run: `pnpm exec vitest run src/components/RegistrationLookupPage.test.tsx`
Expected: FAIL, no se puede resolver `./RegistrationLookupPage`.

- [ ] **Step 3: Implementar** `src/components/RegistrationLookupPage.tsx`

```tsx
import { useEffect, useState } from 'react'
import {
  formatRegistrationDate,
  groupPaymentStatus,
  isRegistrationId,
  type RegisteredPerson,
} from '../domain/registrationLookup'
import { fetchRegistration } from '../infra/registrationLookup'
import { PATHS, navigate } from '../ui/router'
import { primaryButton } from '../ui/styles'

type State =
  | { status: 'loading' }
  | { status: 'not_found' }
  | { status: 'error' }
  | { status: 'found'; people: RegisteredPerson[] }

const linkClass =
  'inline-flex min-h-11 items-center rounded font-bold text-brand underline-offset-4 hover:underline ' +
  'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand'

function HomeLink() {
  return (
    <a
      href={PATHS.home}
      className={linkClass}
      onClick={(event) => {
        event.preventDefault()
        navigate(PATHS.home)
      }}
    >
      Ir al registro
    </a>
  )
}

function PaymentBadge({ people }: { people: RegisteredPerson[] }) {
  const confirmed = groupPaymentStatus(people) === 'confirmed'
  return (
    <p
      className={
        'inline-flex rounded-full px-4 py-1.5 font-bold ' +
        (confirmed ? 'bg-brand text-white' : 'border-2 border-ocean bg-white text-ocean')
      }
    >
      {confirmed ? 'Pago confirmado' : 'Pago en revisión'}
    </p>
  )
}

function PersonCard({ person }: { person: RegisteredPerson }) {
  return (
    <li className="rounded-2xl border border-line bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-display text-lg font-bold text-ink">{person.fullName}</p>
        {person.isPrincipal && (
          <span className="rounded-full bg-lagoon px-3 py-0.5 text-sm font-bold text-ink">Contacto principal</span>
        )}
      </div>
      <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-muted">
        <dt className="sr-only">RUT</dt>
        <dd>RUT {person.rutMasked}</dd>
        {person.age !== null && (
          <>
            <dt className="sr-only">Edad</dt>
            <dd>{person.age} años</dd>
          </>
        )}
        <dt className="sr-only">Transporte</dt>
        <dd>Bus: {person.needsTransport ? 'Sí' : 'No'}</dd>
        <dt className="sr-only">Asistencia</dt>
        <dd className={person.checkedIn ? 'font-bold text-brand' : undefined}>
          {person.checkedIn ? 'Ya ingresó' : 'Sin ingreso'}
        </dd>
      </dl>
    </li>
  )
}

function RegistrationDetails({ people }: { people: RegisteredPerson[] }) {
  const principal = people.find((p) => p.isPrincipal)
  const registeredAt = (principal ?? people[0]).registeredAt
  return (
    <>
      <div className="mt-6 flex flex-col gap-3">
        <PaymentBadge people={people} />
        {registeredAt && (
          <p className="text-muted">
            Inscrito el <span className="font-display">{formatRegistrationDate(registeredAt)}</span>
          </p>
        )}
        {principal && (
          <p className="text-ink">
            Contacto principal: {principal.fullName}
            {principal.phone && (
              <>
                {' · '}
                <a
                  href={`tel:${principal.phone.replace(/\s/g, '')}`}
                  className="font-display font-bold text-brand underline underline-offset-4"
                >
                  {principal.phone}
                </a>
              </>
            )}
          </p>
        )}
      </div>
      <ul aria-label="Personas inscritas" className="mt-8 flex flex-col gap-3">
        {people.map((person, index) => (
          <PersonCard key={`${person.rutMasked}-${index}`} person={person} />
        ))}
      </ul>
    </>
  )
}

export function RegistrationLookupPage({ registrationId }: { registrationId: string }) {
  const validId = isRegistrationId(registrationId)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<State>(validId ? { status: 'loading' } : { status: 'not_found' })

  useEffect(() => {
    const previous = window.document.title
    window.document.title = 'Tu inscripción · Paseo Iglesia ACyM La Florida'
    window.scrollTo?.(0, 0)
    return () => {
      window.document.title = previous
    }
  }, [])

  useEffect(() => {
    if (!validId) return
    let cancelled = false
    fetchRegistration(registrationId).then((result) => {
      if (cancelled) return
      setState(result.kind === 'found' ? { status: 'found', people: result.people } : { status: result.kind })
    })
    return () => {
      cancelled = true
    }
  }, [registrationId, validId, attempt])

  return (
    <main className="max-w-3xl">
      <div className="flex items-center gap-4">
        <img src="/logo.png" alt="" width={320} height={311} className="size-14 shrink-0 object-contain sm:size-16" />
        <h1 className="font-display text-3xl font-bold tracking-tight text-balance sm:text-4xl">
          Tu inscripción al paseo
        </h1>
      </div>

      {state.status === 'loading' && (
        <p role="status" className="mt-6 text-muted">
          Cargando inscripción…
        </p>
      )}

      {state.status === 'not_found' && (
        <div className="mt-6 flex flex-col items-start gap-3">
          <p className="text-lg text-ink">No encontramos esta inscripción. Revisa que el enlace o QR esté completo.</p>
          <HomeLink />
        </div>
      )}

      {state.status === 'error' && (
        <div className="mt-6 flex flex-col items-start gap-4">
          <p role="alert" className="text-lg font-bold text-error">
            No pudimos cargar la inscripción.
          </p>
          <button
            type="button"
            className={primaryButton}
            onClick={() => {
              setState({ status: 'loading' })
              setAttempt((n) => n + 1)
            }}
          >
            Reintentar
          </button>
        </div>
      )}

      {state.status === 'found' && (
        <>
          <RegistrationDetails people={state.people} />
          <div className="mt-8">
            <HomeLink />
          </div>
        </>
      )}
    </main>
  )
}
```

- [ ] **Step 4: Correr y verificar que pasa**

Run: `pnpm exec vitest run src/components/RegistrationLookupPage.test.tsx`
Expected: PASS (9 tests).

- [ ] **Step 5: Lint del componente** (la regla de hooks v7 y `react-refresh`)

Run: `pnpm lint`
Expected: sin errores. Si `react-hooks/set-state-in-effect` marca algo, el `setState` debe quedar solo dentro del `.then`, nunca síncrono en el cuerpo del efecto.

- [ ] **Step 6: Commit**

```bash
git add src/components/RegistrationLookupPage.tsx src/components/RegistrationLookupPage.test.tsx
git commit -m "feat: add registration lookup page"
```

---

### Task 5: Montar la página en `App`

**Files:**
- Modify: `src/App.tsx`
- Test: `src/App.test.tsx`

**Interfaces:**
- Consumes: `RegistrationLookupPage` (Task 4); `Route` con `registrationId` (Task 3).
- Produces: nada nuevo.

- [ ] **Step 1: Escribir el test que falla** — en `src/App.test.tsx` agregar, después de los imports:

```tsx
import { vi } from 'vitest'

const { fetchRegistration } = vi.hoisted(() => ({ fetchRegistration: vi.fn() }))
vi.mock('./infra/registrationLookup', () => ({ fetchRegistration }))
```

(Unir `vi` al import existente de `vitest` en lugar de duplicar la línea.) Y dentro de `describe('App: rutas públicas', …)`:

```tsx
  it('RL-19: /inscripcion/<id> muestra la consulta, sin formulario, con el pie legal', async () => {
    fetchRegistration.mockResolvedValue({ kind: 'not_found' })
    openAt('/inscripcion/3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70')

    expect(screen.getByRole('heading', { level: 1, name: 'Tu inscripción al paseo' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Nombre')).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Información legal' })).toBeInTheDocument()
    expect(await screen.findByText(/No encontramos esta inscripción/)).toBeInTheDocument()
    expect(fetchRegistration).toHaveBeenCalledWith('3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70')
    expect(window.location.pathname).toBe('/inscripcion/3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70')
  })
```

- [ ] **Step 2: Correr y verificar que falla**

Run: `pnpm exec vitest run src/App.test.tsx -t "RL-19"`
Expected: FAIL (hoy `registration` cae en el wizard o no renderiza nada).

- [ ] **Step 3: Implementar** — en `src/App.tsx`:

  - Importar: `import { RegistrationLookupPage } from './components/RegistrationLookupPage'`
  - En el JSX, antes de la línea del `RegistrationPage`:

```tsx
      {route.name === 'registration' && (
        <RegistrationLookupPage key={route.registrationId} registrationId={route.registrationId ?? ''} />
      )}
```

  - El `SiteFooter` queda con `openInNewTab={route.name === 'home' || route.name === 'unknown'}` (en la consulta los enlaces legales abren en la misma pestaña).

- [ ] **Step 4: Correr y verificar que pasa**

Run: `pnpm exec vitest run src/App.test.tsx`
Expected: PASS (todos, incluido `RL-19`).

- [ ] **Step 5: Commit**

```bash
git add src/App.tsx src/App.test.tsx
git commit -m "feat: render registration lookup at /inscripcion/:id"
```

---

### Task 6: Política de Privacidad, versión nueva

**Files:**
- Modify: `src/content/legal/privacyPolicy.ts` (secciones `finalidades` y `destinatarios`)
- Modify: `src/content/legal/organization.ts:23` (`PRIVACY_VERSION`)
- Test: `src/content/legal/privacyPolicy.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces: `PRIVACY_VERSION` con la fecha de publicación.

- [ ] **Step 1: Escribir los tests que fallan** — al final del `describe('privacyPolicy', …)` en `src/content/legal/privacyPolicy.test.ts`:

```ts
  it('PV-28: las finalidades declaran la página del código QR y qué muestra', () => {
    const items = privacyPolicy.sections.find((s) => s.id === 'finalidades')?.items ?? []
    const qrPage = items.find((item) => item.includes('página que abre el código QR'))
    expect(qrPage).toBeDefined()
    expect(qrPage).toContain('RUT parcial')
    expect(qrPage).toContain('teléfono del participante principal')
    expect(qrPage).toContain('no lo compartas')
  })

  it('PV-29: Supabase figura entre los destinatarios', () => {
    const items = privacyPolicy.sections.find((s) => s.id === 'destinatarios')?.items ?? []
    expect(items.some((item) => item.startsWith('Supabase'))).toBe(true)
  })
```

- [ ] **Step 2: Correr y verificar que falla**

Run: `pnpm exec vitest run src/content/legal/privacyPolicy.test.ts -t "PV-2[89]"`
Expected: FAIL en `PV-28` y `PV-29`.

- [ ] **Step 3: Implementar el contenido** — en `src/content/legal/privacyPolicy.ts`:

  - En `finalidades.items`, justo después de `'Emitir y enviar la entrada digital con código QR al correo del participante principal.',` agregar:

```ts
        'Mostrar el comprobante de la inscripción en la página que abre el código QR: el nombre, el RUT parcial, la edad, si usa el bus, el estado del pago y la asistencia de cada participante, y el teléfono del participante principal. Cualquiera que tenga el enlace o el código puede ver esa página, así que no lo compartas fuera de tu grupo.',
```

  - En `destinatarios.items`, justo después de `'Google Sheets (Google Workspace): guarda el registro de las inscripciones.',` agregar:

```ts
        'Supabase (base de datos): guarda las inscripciones y los asientos del bus, y entrega los datos del comprobante que muestra la página del código QR.',
```

- [ ] **Step 4: Subir la versión** — en `src/content/legal/organization.ts` cambiar `export const PRIVACY_VERSION = '2026-12-11'` por la fecha del día en que se implementa (formato `AAAA-MM-DD`, p. ej. `'2026-12-15'`). No tocar `TERMS_VERSION`.

Luego buscar referencias fijas a la versión vieja en tests:

Run: `grep -rn "2026-12-11" src`
Expected: solo `TERMS_VERSION` y la huella de Términos (`VERSION_FINGERPRINTS['2026-12-11']`). Si algún test de privacidad o consentimiento fija `'2026-12-11'` para la privacidad, cambiarlo para que use `PRIVACY_VERSION`.

- [ ] **Step 5: Correr la suite legal y de consentimiento**

Run: `pnpm exec vitest run src/content src/domain/consent.test.ts src/components/ConsentFields.test.tsx src/components/LegalDialog.test.tsx`
Expected: PASS (incluye `PV-06` con 9 secciones y `PV-28`, `PV-29`).

- [ ] **Step 6: Commit**

```bash
git add src/content/legal/privacyPolicy.ts src/content/legal/privacyPolicy.test.ts src/content/legal/organization.ts
git commit -m "feat: privacy policy declares the QR page and Supabase (new version)"
```

---

### Task 7: Documentación, SQL y verificación final

**Files:**
- Modify: `CLAUDE.md` (sección Specs, Architecture → domain/infra, Commands → Supabase)
- Modify: `specs/Especificación técnica: SPA de Registro para Paseo de Iglesia.md` (flujo de Make, punto 3 "Generación de Código QR")
- Modify: `specs/SPEC-002: Arquitectura UI, Flujo Multi-Step e Integración con Make.md` §2.6
- Modify: `specs/SPEC-003: Política de Privacidad y Consentimiento.md` (§3 contenido, matriz con `PV-28`/`PV-29`, criterio `PV-01` a `PV-29`)
- Modify: `specs/SPEC-006: Cupo del Bus de Acercamiento.md` §4
- Modify: `specs/SPEC-007: Consulta de Inscripción por QR.md` (estado → "Implementado")

- [ ] **Step 1: `CLAUDE.md`**

  - En "Specs", después de la línea de SPEC-006:
    ```markdown
    - `specs/SPEC-007: …`: read-only registration lookup at `/inscripcion/{ID_REGISTRO}` (the URL Make puts in the QR). The SPA calls the RPC `registration_by_id(p_id)`, which masks the RUT and returns the phone only for the principal contact; `subscribers` has RLS and no `anon` policy. Unlike SPEC-006 it does not fail open: on any failure the page shows an error with "Reintentar". It also adds the QR page and Supabase to the Privacy Policy. Its test matrix uses the IDs RL- (plus PV-28, PV-29).
    ```
  - En "Architecture" → `src/domain/`: agregar `registrationLookup` a la lista de módulos.
  - En "Architecture" → `src/infra/`: agregar *"`supabaseClient.ts` holds the shared Supabase client (publishable key, no session). `fetchRegistration` (`registrationLookup.ts`) calls `registration_by_id` with a 5 s timeout and returns `found`, `not_found` or `error`."*
  - En "Architecture" → `src/components/`: agregar *"`RegistrationLookupPage` (route `/inscripcion/:id`, keyed by id) validates the UUID before querying and owns the loading / not found / error / found states."*

- [ ] **Step 2: Specs relacionadas** — aplicar los cambios de la tabla §11 de SPEC-007 en cada archivo listado arriba (una o dos líneas cada uno, en el estilo de la spec). En SPEC-003 copiar el texto exacto de los dos ítems de SPEC-007 §6.4 y las filas `PV-28`/`PV-29` de SPEC-007 §9.5. Cambiar el estado de SPEC-007 a `Implementado (SDD), v1. Pendiente externo: D-1 (§8)`.

- [ ] **Step 3: Verificación completa**

Run: `pnpm test:run && pnpm lint && pnpm build`
Expected: todos los tests en verde, lint sin errores, `tsc -b` y `vite build` OK.

- [ ] **Step 4: Commit**

```bash
git add CLAUDE.md specs
git commit -m "docs: document SPEC-007 across CLAUDE.md and related specs"
```

- [ ] **Step 5: Pasos manuales del usuario** (no los ejecuta el agente; dejarlos listados en el resumen final)

  1. En el SQL editor de Supabase, aplicar el SQL de SPEC-007 §3.1.
  2. Insertar una inscripción de prueba con `RUT` con prefijo `PRUEBA-` y un `ID_REGISTRO` UUID, y comprobar:
     ```sql
     select * from public.registration_by_id('<uuid de prueba>');
     select * from public.registration_by_id(upper('<uuid de prueba>'));  -- mismas filas
     ```
     El RUT sale enmascarado y `phone` solo en la fila del principal.
  3. Con la key publicable, `select * from subscribers` vía Data API no devuelve filas.
  4. `pnpm dev` y abrir `http://localhost:5173/inscripcion/<uuid de prueba>`: se ve el grupo. Un UUID inexistente muestra "No encontramos esta inscripción".
  5. La iglesia aprueba el texto nuevo de la Política antes de publicar.
  6. Quien mantiene Make configura el QR con `https://paseo-iglesia.vercel.app/inscripcion/{ID_REGISTRO}` (D-1).
  7. Borrar las filas `PRUEBA-`.
