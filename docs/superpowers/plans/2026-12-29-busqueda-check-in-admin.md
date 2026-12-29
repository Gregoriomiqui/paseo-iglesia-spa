# Búsqueda y Check-in desde Administración: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que un admin encuentre una inscripción desde `/admin` (QR del comprobante, QR del carnet, RUT o ID) y haga el check-in del grupo.

**Architecture:** Dominio puro para interpretar lo escrito o escaneado, una RPC solo para admins que traduce RUT a `ID_REGISTRO`, y un tab nuevo que reutiliza `fetchRegistration`, `setCheckIn`, `CheckInPanel` y la vista de `/inscripcion`.

**Tech Stack:** React 19, TypeScript, Tailwind CSS v4, Supabase, Vitest + RTL, `qr-scanner`.

**Spec:** `specs/SPEC-010: Búsqueda y Check-in desde Administración.md`

## Global Constraints

- Identificadores en inglés; textos de UI y nombres de test en español. Los tests empiezan con su ID `BU-`.
- Imports solo hacia abajo: components → infra → domain.
- Estilos solo con Tailwind y los tokens de `src/index.css`.
- `verbatimModuleSyntax` (`import type`), sin `enum`, sin código sin usar.
- Los archivos de componentes exportan solo componentes.
- Infraestructura nunca lanza. Timeout de Supabase: 5 s.
- Única dependencia nueva: `qr-scanner`, cargada con `import()`.
- El SQL (§2) ya está ejecutado.
- Commits en la rama `feat/busqueda-check-in`, terminados con `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`. Sin push ni PR.

## Review Focus

1. El escáner lee el mismo QR muchas veces por segundo: una sola búsqueda (Task 4).
2. La cámara termina de abrir después de cerrar la vista: se apaga igual (Task 4).
3. "Volver" mientras se guarda un check-in: la recarga tardía no reabre el resultado (Task 5).
4. El check-in se guarda pero la recarga falla: toast de éxito y "Reintentar", sin repetir el check-in (Task 5).
5. Un QR con una URL ajena que contiene `/inscripcion/<uuid>`: solo se usa el UUID, nunca se navega (Task 1, `BU-03`).

## Archivos

| Archivo | Responsabilidad |
| --- | --- |
| `src/domain/adminSearch.ts` | Interpretar texto escrito o escaneado |
| `src/infra/registrationSearch.ts` | RPC `registration_ids_by_rut` |
| `src/infra/qrScanner.ts` | Envoltorio de `qr-scanner` |
| `src/components/RegistrationDetails.tsx` | Vista del grupo (movida desde `RegistrationLookupPage`) |
| `src/components/Toast.tsx` | Aviso temporal |
| `src/components/QrScannerView.tsx` | Cámara y mensajes del escáner |
| `src/components/CheckInSearch.tsx` | Búsqueda, selección y resultado |
| `src/components/AdminMenu.tsx` | Tabs |

---

### Task 1: Dominio `adminSearch`

**Files:** Create `src/domain/adminSearch.ts`, `src/domain/adminSearch.test.ts`

**Interfaces:**
- Consumes: `isRegistrationId` (`registrationLookup.ts`), `validateRut`, `normalizeRut` (`rut.ts`)
- Produces: `SearchTarget`, `ScanMode`, `parseSearchInput(value: string): SearchTarget | null`, `parseScannedCode(value: string, mode: ScanMode): SearchTarget | null`

- [ ] **Step 1: Crear la rama**

```bash
git switch -c feat/busqueda-check-in
git add specs docs && git commit -m "docs: add SPEC-010 and implementation plan"
```

- [ ] **Step 2: Test que falla**

```ts
import { describe, expect, it } from 'vitest'
import { parseScannedCode, parseSearchInput } from './adminSearch'

const ID = '3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70'
const RECEIPT = `https://paseo-iglesia.vercel.app/inscripcion/${ID}`
const CARD = 'https://portal.sidiv.registrocivil.cl/docstatus?RUN=12345678-5&type=CEDULA&serial=1'

describe('parseSearchInput', () => {
  it('BU-01: reconoce un UUID y un RUT', () => {
    expect(parseSearchInput(`  ${ID} `)).toEqual({ kind: 'id', id: ID })
    expect(parseSearchInput('10.000.013-k')).toEqual({ kind: 'rut', rut: '10000013-K' })
  })

  it.each(['', '   ', 'hola', '12.345.678-9'])('BU-02: "%s" → null', (value) => {
    expect(parseSearchInput(value)).toBeNull()
  })
})

describe('parseScannedCode', () => {
  it.each([RECEIPT, `${RECEIPT}/`, ID, `https://otro.sitio/inscripcion/${ID}`])('BU-03: comprobante %s', (value) => {
    expect(parseScannedCode(value, 'receipt')).toEqual({ kind: 'id', id: ID })
  })

  it.each(['https://paseo-iglesia.vercel.app/terminos', 'hola', CARD])('BU-04: %s no es comprobante', (value) => {
    expect(parseScannedCode(value, 'receipt')).toBeNull()
  })

  it('BU-05: toma el RUN del QR del carnet', () => {
    expect(parseScannedCode(CARD, 'idCard')).toEqual({ kind: 'rut', rut: '12345678-5' })
  })

  it.each([
    'https://portal.sidiv.registrocivil.cl/docstatus?type=CEDULA',
    'https://portal.sidiv.registrocivil.cl/docstatus?RUN=12345678-9',
    RECEIPT,
    '12345678-5',
  ])('BU-06: %s no es carnet', (value) => {
    expect(parseScannedCode(value, 'idCard')).toBeNull()
  })
})
```

- [ ] **Step 3:** `pnpm exec vitest run src/domain/adminSearch.test.ts` → FAIL (no existe el módulo).

- [ ] **Step 4: Implementar**

```ts
import { isRegistrationId } from './registrationLookup'
import { normalizeRut, validateRut } from './rut'

export type SearchTarget = { kind: 'id'; id: string } | { kind: 'rut'; rut: string }
export type ScanMode = 'receipt' | 'idCard'

const RECEIPT_PATH = /^\/inscripcion\/([^/]+)\/?$/

const idTarget = (value: string): SearchTarget | null =>
  isRegistrationId(value) ? { kind: 'id', id: value } : null
const rutTarget = (value: string): SearchTarget | null =>
  validateRut(value) ? { kind: 'rut', rut: normalizeRut(value) } : null

function toUrl(value: string): URL | null {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

/** Lo que el admin escribe a mano (SPEC-010 §3). */
export function parseSearchInput(value: string): SearchTarget | null {
  const text = value.trim()
  return idTarget(text) ?? rutTarget(text)
}

/** El texto de un QR. De una URL solo se extrae el dato: nunca se navega a ella. */
export function parseScannedCode(value: string, mode: ScanMode): SearchTarget | null {
  const text = value.trim()
  const url = toUrl(text)
  if (mode === 'idCard') return rutTarget(url?.searchParams.get('RUN') ?? '')
  return idTarget(url ? (RECEIPT_PATH.exec(url.pathname)?.[1] ?? '') : text)
}
```

- [ ] **Step 5:** mismo comando → PASS.
- [ ] **Step 6:** `git add src/domain && git commit -m "feat: parse admin search input and scanned codes"`

---

### Task 2: Infra `findRegistrationIdsByRut`

**Files:** Create `src/infra/registrationSearch.ts`, `src/infra/registrationSearch.test.ts`

**Interfaces:**
- Consumes: `getSupabaseClient()`
- Produces: `RutSearchResult`, `findRegistrationIdsByRut(rut: string): Promise<RutSearchResult>`

- [ ] **Step 1: Test que falla**

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { rpc, abortSignal, createClient } = vi.hoisted(() => {
  const rpc = vi.fn()
  return { rpc, abortSignal: vi.fn(), createClient: vi.fn(() => ({ rpc })) }
})
vi.mock('@supabase/supabase-js', () => ({ createClient }))

const RUT = '12345678-5'

/** El cliente se guarda en el módulo: cada test importa una copia nueva. */
async function load() {
  vi.resetModules()
  return import('./registrationSearch')
}

function respondWith(result: { data: unknown; error: unknown; status?: number }) {
  abortSignal.mockResolvedValue(result)
  rpc.mockReturnValue({ abortSignal })
}

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://proyecto.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_prueba')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

describe('findRegistrationIdsByRut', () => {
  it.each([[['a']], [['a', 'b']]])('BU-07: devuelve %j', async (ids) => {
    respondWith({ data: ids, error: null, status: 200 })
    const { findRegistrationIdsByRut } = await load()

    await expect(findRegistrationIdsByRut(RUT)).resolves.toEqual({ kind: 'found', ids })
    expect(rpc).toHaveBeenCalledWith('registration_ids_by_rut', { p_rut: RUT })
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal))
  })

  it('BU-07: sin filas → not_found', async () => {
    respondWith({ data: [], error: null, status: 200 })
    const { findRegistrationIdsByRut } = await load()

    await expect(findRegistrationIdsByRut(RUT)).resolves.toEqual({ kind: 'not_found' })
  })

  it('BU-08: 42501 o 401 → forbidden', async () => {
    const { findRegistrationIdsByRut } = await load()

    respondWith({ data: null, error: { code: '42501' }, status: 403 })
    await expect(findRegistrationIdsByRut(RUT)).resolves.toEqual({ kind: 'forbidden' })
    respondWith({ data: null, error: { code: 'PGRST301' }, status: 401 })
    await expect(findRegistrationIdsByRut(RUT)).resolves.toEqual({ kind: 'forbidden' })
  })

  it('BU-08: otro error, forma inesperada o excepción → error', async () => {
    const { findRegistrationIdsByRut } = await load()

    respondWith({ data: null, error: { code: 'PGRST202' }, status: 404 })
    await expect(findRegistrationIdsByRut(RUT)).resolves.toEqual({ kind: 'error' })
    respondWith({ data: [1], error: null, status: 200 })
    await expect(findRegistrationIdsByRut(RUT)).resolves.toEqual({ kind: 'error' })
    abortSignal.mockRejectedValue(new DOMException('timeout', 'TimeoutError'))
    await expect(findRegistrationIdsByRut(RUT)).resolves.toEqual({ kind: 'error' })
  })

  it('BU-08: sin variables de entorno → error', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    const { findRegistrationIdsByRut } = await load()

    await expect(findRegistrationIdsByRut(RUT)).resolves.toEqual({ kind: 'error' })
    expect(rpc).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2:** `pnpm exec vitest run src/infra/registrationSearch.test.ts` → FAIL.

- [ ] **Step 3: Implementar**

```ts
import { getSupabaseClient } from './supabaseClient'

const TIMEOUT_MS = 5_000

export type RutSearchResult =
  | { kind: 'found'; ids: string[] }
  | { kind: 'not_found' }
  | { kind: 'forbidden' }
  | { kind: 'error' }

/** `ID_REGISTRO` de las inscripciones donde está el RUT; solo para admins (SPEC-010 §4.1). Nunca lanza. */
export async function findRegistrationIdsByRut(rut: string): Promise<RutSearchResult> {
  const supabase = getSupabaseClient()
  if (!supabase) return { kind: 'error' }
  try {
    const { data, error, status } = await supabase
      .rpc('registration_ids_by_rut', { p_rut: rut })
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
    if (error) return error.code === '42501' || status === 401 ? { kind: 'forbidden' } : { kind: 'error' }
    if (!Array.isArray(data) || !data.every((id) => typeof id === 'string')) return { kind: 'error' }
    return data.length > 0 ? { kind: 'found', ids: data } : { kind: 'not_found' }
  } catch {
    return { kind: 'error' }
  }
}
```

- [ ] **Step 4:** mismo comando → PASS.
- [ ] **Step 5:** `git add src/infra && git commit -m "feat: look up registrations by RUT"`

---

### Task 3: `RegistrationDetails` y `Toast`

**Files:**
- Create: `src/components/RegistrationDetails.tsx`, `src/components/Toast.tsx`, `src/components/Toast.test.tsx`
- Modify: `src/components/RegistrationLookupPage.tsx`

**Interfaces:**
- Produces: `RegistrationDetails({ people: RegisteredPerson[], checkIn?: ReactNode })`, `Toast({ message: string, onDone: () => void })`, `TOAST_MS` no se exporta.

- [ ] **Step 1: Mover sin cambiar** `PaymentBadge`, `PersonCard` y `RegistrationDetails` de `RegistrationLookupPage.tsx` (incluidos sus comentarios) a `RegistrationDetails.tsx`; exportar solo `RegistrationDetails`. Imports del archivo nuevo:

```ts
import type { ReactNode } from 'react'
import { formatRegistrationDate, groupPaymentStatus, type RegisteredPerson } from '../domain/registrationLookup'
```

En la página, importar `{ RegistrationDetails }` y dejar de importar `ReactNode`, `formatRegistrationDate` y `groupPaymentStatus`.

- [ ] **Step 2:** `pnpm exec vitest run src/components/RegistrationLookupPage.test.tsx` → PASS sin tocar el test.

- [ ] **Step 3: Test que falla** (`Toast.test.tsx`)

```tsx
import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Toast } from './Toast'

afterEach(() => {
  vi.useRealTimers()
})

describe('Toast', () => {
  it('BU-21: se anuncia como status y avisa a los 4 s', () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    render(<Toast message="Ingreso registrado" onDone={onDone} />)

    expect(screen.getByRole('status')).toHaveTextContent('Ingreso registrado')
    act(() => vi.advanceTimersByTime(3_999))
    expect(onDone).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(onDone).toHaveBeenCalledTimes(1)
  })
})
```

- [ ] **Step 4:** `pnpm exec vitest run src/components/Toast.test.tsx` → FAIL.

- [ ] **Step 5: Implementar**

```tsx
import { useEffect } from 'react'

const TOAST_MS = 4_000

/** Aviso de éxito que desaparece solo (SPEC-010 §5.4). Para otro aviso, cambiar la `key`. */
export function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDone, TOAST_MS)
    return () => clearTimeout(timer)
  }, [onDone])

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-4 z-10 mx-auto max-w-sm rounded-2xl bg-ink px-5 py-4 text-center font-bold text-white shadow-lg"
    >
      {message}
    </div>
  )
}
```

- [ ] **Step 6:** mismo comando → PASS.
- [ ] **Step 7:** `git add src/components && git commit -m "refactor: extract registration details and add toast"`

---

### Task 4: Escáner de cámara

**Files:** Create `src/infra/qrScanner.ts`, `src/infra/qrScanner.test.ts`, `src/components/QrScannerView.tsx`, `src/components/QrScannerView.test.tsx`; Modify `package.json`

**Interfaces:**
- Consumes: `parseScannedCode`, `ScanMode`, `SearchTarget`
- Produces: `startQrScanner(video, onCode): Promise<ScannerHandle | null>`, `QrScannerView({ mode: ScanMode, onTarget: (t: SearchTarget) => void, onCancel: () => void })`

- [ ] **Step 1:** `pnpm add qr-scanner` y confirmar en `node_modules/qr-scanner/types/qr-scanner.d.ts` las firmas del constructor, `start`, `stop` y `destroy`.

- [ ] **Step 2: Test que falla** (`qrScanner.test.ts`)

```ts
import { afterEach, describe, expect, it, vi } from 'vitest'
import { startQrScanner } from './qrScanner'

const { start, destroy, ctor } = vi.hoisted(() => ({ start: vi.fn(), destroy: vi.fn(), ctor: vi.fn() }))
vi.mock('qr-scanner', () => ({
  default: class {
    start = start
    destroy = destroy
    constructor(...args: unknown[]) {
      ctor(...args)
    }
  },
}))

afterEach(() => {
  vi.clearAllMocks()
})

describe('startQrScanner', () => {
  it('BU-09: avisa el texto leído y stop libera la cámara', async () => {
    start.mockResolvedValue(undefined)
    const onCode = vi.fn()
    const video = document.createElement('video')

    const handle = await startQrScanner(video, onCode)
    ctor.mock.calls[0][1]({ data: 'hola' })

    expect(ctor.mock.calls[0][0]).toBe(video)
    expect(onCode).toHaveBeenCalledWith('hola')
    handle?.stop()
    expect(destroy).toHaveBeenCalled()
  })

  it('BU-09: sin cámara o permiso → null y libera', async () => {
    start.mockRejectedValue('Camera not found.')

    await expect(startQrScanner(document.createElement('video'), vi.fn())).resolves.toBeNull()
    expect(destroy).toHaveBeenCalled()
  })
})
```

- [ ] **Step 3:** `pnpm exec vitest run src/infra/qrScanner.test.ts` → FAIL.

- [ ] **Step 4: Implementar**

```ts
export type ScannerHandle = { stop: () => void }

/** Abre la cámara trasera y avisa cada QR leído; `null` si no se puede (SPEC-010 §4.2). Nunca lanza. */
export async function startQrScanner(
  video: HTMLVideoElement,
  onCode: (text: string) => void,
): Promise<ScannerHandle | null> {
  try {
    const { default: QrScanner } = await import('qr-scanner')
    const scanner = new QrScanner(video, (result) => onCode(result.data), {
      preferredCamera: 'environment',
      returnDetailedScanResult: true,
    })
    try {
      await scanner.start()
    } catch {
      scanner.destroy()
      return null
    }
    return { stop: () => scanner.destroy() }
  } catch {
    return null
  }
}
```

- [ ] **Step 5:** mismo comando → PASS.

- [ ] **Step 6: Test que falla** (`QrScannerView.test.tsx`)

```tsx
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QrScannerView } from './QrScannerView'

const { startQrScanner, stop } = vi.hoisted(() => ({ startQrScanner: vi.fn(), stop: vi.fn() }))
vi.mock('../infra/qrScanner', () => ({ startQrScanner }))

const ID = '3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70'
let emit: (text: string) => void

beforeEach(() => {
  startQrScanner.mockImplementation(async (_video: HTMLVideoElement, onCode: (text: string) => void) => {
    emit = onCode
    return { stop }
  })
})

afterEach(() => {
  vi.clearAllMocks()
})

async function renderView() {
  const onTarget = vi.fn()
  const onCancel = vi.fn()
  const view = render(<QrScannerView mode="receipt" onTarget={onTarget} onCancel={onCancel} />)
  await act(async () => {})
  return { ...view, onTarget, onCancel }
}

describe('QrScannerView', () => {
  it('BU-19: avisa un código ajeno y sigue; el primero válido se usa una sola vez', async () => {
    const { onTarget } = await renderView()

    act(() => emit('hola'))
    expect(screen.getByRole('alert')).toHaveTextContent('Ese código no es un comprobante de inscripción.')
    expect(stop).not.toHaveBeenCalled()

    act(() => {
      emit(ID)
      emit(ID)
    })
    expect(onTarget).toHaveBeenCalledTimes(1)
    expect(onTarget).toHaveBeenCalledWith({ kind: 'id', id: ID })
    expect(stop).toHaveBeenCalled()
  })

  it('BU-20: "Cancelar" avisa y desmontar apaga la cámara', async () => {
    const { onCancel, unmount } = await renderView()

    await userEvent.setup().click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onCancel).toHaveBeenCalled()
    unmount()
    expect(stop).toHaveBeenCalled()
  })

  it('BU-20: si la cámara abre después de desmontar, también se apaga', async () => {
    let resolve: (handle: { stop: () => void }) => void = () => {}
    startQrScanner.mockReturnValue(new Promise((r) => (resolve = r)))
    const { unmount } = render(<QrScannerView mode="receipt" onTarget={vi.fn()} onCancel={vi.fn()} />)

    unmount()
    await act(async () => resolve({ stop }))
    expect(stop).toHaveBeenCalled()
  })

  it('BU-20: sin cámara muestra la alerta', async () => {
    startQrScanner.mockResolvedValue(null)
    await renderView()

    expect(screen.getByRole('alert')).toHaveTextContent(
      'No pudimos usar la cámara. Revisa el permiso o escribe el RUT o el ID.',
    )
  })
})
```

- [ ] **Step 7:** `pnpm exec vitest run src/components/QrScannerView.test.tsx` → FAIL.

- [ ] **Step 8: Implementar**

```tsx
import { useEffect, useRef, useState } from 'react'
import { parseScannedCode, type ScanMode, type SearchTarget } from '../domain/adminSearch'
import { startQrScanner, type ScannerHandle } from '../infra/qrScanner'
import { secondaryButton } from '../ui/styles'

const COPY = {
  receipt: {
    help: 'Apunta al código QR del comprobante.',
    wrong: 'Ese código no es un comprobante de inscripción.',
  },
  idCard: { help: 'Apunta al código QR del carnet.', wrong: 'Ese código no es un carnet.' },
} as const

const NO_CAMERA = 'No pudimos usar la cámara. Revisa el permiso o escribe el RUT o el ID.'

interface QrScannerViewProps {
  mode: ScanMode
  onTarget: (target: SearchTarget) => void
  onCancel: () => void
}

/** Cámara abierta hasta leer un código del modo pedido (SPEC-010 §5.3). */
export function QrScannerView({ mode, onTarget, onCancel }: QrScannerViewProps) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  // En un ref para que un callback nuevo no reinicie la cámara.
  const onTargetRef = useRef(onTarget)
  useEffect(() => {
    onTargetRef.current = onTarget
  })

  useEffect(() => {
    let handle: ScannerHandle | null = null
    let done = false
    startQrScanner(video.current!, (text) => {
      if (done) return
      const target = parseScannedCode(text, mode)
      if (!target) {
        setError(COPY[mode].wrong)
        return
      }
      done = true
      handle?.stop()
      handle = null
      onTargetRef.current(target)
    }).then((started) => {
      if (done) started?.stop()
      else if (!started) setError(NO_CAMERA)
      else handle = started
    })
    return () => {
      done = true
      handle?.stop()
      handle = null
    }
  }, [mode])

  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-ink">{COPY[mode].help}</p>
      <video ref={video} muted playsInline className="aspect-square w-full max-w-sm rounded-2xl bg-ink object-cover" />
      {error && (
        <p role="alert" className="font-bold text-error">
          {error}
        </p>
      )}
      <button type="button" className={secondaryButton} onClick={onCancel}>
        Cancelar
      </button>
    </div>
  )
}
```

- [ ] **Step 9:** mismo comando → PASS.
- [ ] **Step 10:** `git add package.json pnpm-lock.yaml src && git commit -m "feat: add QR camera scanner"`

---

### Task 5: `CheckInSearch`

**Files:** Create `src/components/CheckInSearch.tsx`, `src/components/CheckInSearch.test.tsx`

**Interfaces:**
- Consumes: todo lo anterior, `fetchRegistration`, `setCheckIn`, `CheckInPanel({ people, onSetCheckIn })`, `Field`
- Produces: `CheckInSearch({ active: boolean, onSignOut: (options?: { expired?: boolean }) => void })`

- [ ] **Step 1: Test que falla**

```tsx
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeRegisteredPerson } from '../domain/testUtils'
import type { RegistrationLookupResult } from '../infra/registrationLookup'
import { CheckInSearch } from './CheckInSearch'

const mocks = vi.hoisted(() => ({
  fetchRegistration: vi.fn(),
  setCheckIn: vi.fn(),
  findRegistrationIdsByRut: vi.fn(),
  startQrScanner: vi.fn(),
  stop: vi.fn(),
}))
vi.mock('../infra/registrationLookup', () => ({ fetchRegistration: mocks.fetchRegistration }))
vi.mock('../infra/checkIn', () => ({ setCheckIn: mocks.setCheckIn }))
vi.mock('../infra/registrationSearch', () => ({ findRegistrationIdsByRut: mocks.findRegistrationIdsByRut }))
vi.mock('../infra/qrScanner', () => ({ startQrScanner: mocks.startQrScanner }))

const ID = '3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70'
const OTHER = '7a1b2c3d-1111-4222-8333-944445555666'
const RUT = '12.345.678-5'
const onSignOut = vi.fn()
let emit: (text: string) => void

const found = (checkedIn: boolean, name?: string): RegistrationLookupResult => ({
  kind: 'found',
  people: [
    makeRegisteredPerson({ checkedIn, ...(name && { fullName: name }) }),
    makeRegisteredPerson({ fullName: 'Luis Pérez', isPrincipal: false, phone: null, checkedIn }),
  ],
})

beforeEach(() => {
  mocks.fetchRegistration.mockResolvedValue(found(false))
  mocks.findRegistrationIdsByRut.mockResolvedValue({ kind: 'found', ids: [ID] })
  mocks.startQrScanner.mockImplementation(async (_video: HTMLVideoElement, onCode: (text: string) => void) => {
    emit = onCode
    return { stop: mocks.stop }
  })
})

afterEach(() => {
  vi.clearAllMocks()
})

function renderSearch() {
  const view = render(<CheckInSearch active onSignOut={onSignOut} />)
  return { ...view, user: userEvent.setup() }
}

async function search(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.type(screen.getByLabelText('RUT o ID de registro'), text)
  await user.click(screen.getByRole('button', { name: 'Buscar' }))
}

const people = () => screen.findByRole('list', { name: 'Personas inscritas' })
const checkInButton = () => screen.getByRole('button', { name: 'Registrar ingreso del grupo' })

describe('CheckInSearch · búsqueda', () => {
  it('BU-11: entrada no válida muestra el error y no consulta', async () => {
    const { user } = renderSearch()

    await search(user, 'hola')

    expect(screen.getByText('Escribe un RUT o un ID de registro válido')).toBeInTheDocument()
    expect(mocks.fetchRegistration).not.toHaveBeenCalled()
    expect(mocks.findRegistrationIdsByRut).not.toHaveBeenCalled()
  })

  it('BU-12: por ID muestra el resultado', async () => {
    const { user } = renderSearch()

    await search(user, ID)

    expect(within(await people()).getAllByRole('listitem')).toHaveLength(2)
    expect(mocks.fetchRegistration).toHaveBeenCalledWith(ID)
    expect(mocks.findRegistrationIdsByRut).not.toHaveBeenCalled()
  })

  it('BU-13: por RUT muestra a todo el grupo', async () => {
    const { user } = renderSearch()

    await search(user, RUT)

    expect(within(await people()).getByText('Luis Pérez')).toBeInTheDocument()
    expect(mocks.findRegistrationIdsByRut).toHaveBeenCalledWith('12345678-5')
    expect(mocks.fetchRegistration).toHaveBeenCalledWith(ID)
  })

  it('BU-14: con dos inscripciones deja elegir', async () => {
    mocks.findRegistrationIdsByRut.mockResolvedValue({ kind: 'found', ids: [ID, OTHER] })
    mocks.fetchRegistration.mockImplementation(async (id: string) =>
      found(false, id === ID ? 'Ana Soto' : 'Pedro Rojas'),
    )
    const { user } = renderSearch()

    await search(user, RUT)
    await user.click(await screen.findByRole('button', { name: /Pedro Rojas/ }))

    expect(within(await people()).getByText('Pedro Rojas')).toBeInTheDocument()
  })

  it.each([
    ['not_found', 'No encontramos una inscripción.'],
    ['error', 'No pudimos buscar. Intenta de nuevo.'],
  ] as const)('BU-15: %s muestra la alerta y conserva lo escrito', async (kind, message) => {
    mocks.findRegistrationIdsByRut.mockResolvedValue({ kind })
    const { user } = renderSearch()

    await search(user, RUT)

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByLabelText('RUT o ID de registro')).toHaveValue(RUT)
  })

  it('BU-15: forbidden cierra la sesión como expirada', async () => {
    mocks.findRegistrationIdsByRut.mockResolvedValue({ kind: 'forbidden' })
    const { user } = renderSearch()

    await search(user, RUT)

    expect(onSignOut).toHaveBeenCalledWith({ expired: true })
  })
})

describe('CheckInSearch · check-in', () => {
  it('BU-16: registra, recarga y muestra el toast; luego deshace', async () => {
    mocks.setCheckIn.mockResolvedValue({ kind: 'ok' })
    mocks.fetchRegistration.mockResolvedValueOnce(found(false)).mockResolvedValueOnce(found(true))
    const { user } = renderSearch()
    await search(user, ID)
    await people()

    await user.click(checkInButton())
    expect(mocks.setCheckIn).toHaveBeenCalledWith(ID, true)
    expect(await screen.findByRole('status')).toHaveTextContent('Ingreso registrado')

    await user.click(screen.getByRole('button', { name: 'Deshacer ingreso' }))
    expect(mocks.setCheckIn).toHaveBeenLastCalledWith(ID, false)
    expect(await screen.findByText('Ingreso deshecho')).toBeInTheDocument()
  })

  it('BU-16: si la recarga falla tras guardar, hay toast y "Reintentar" sin repetir el check-in', async () => {
    mocks.setCheckIn.mockResolvedValue({ kind: 'ok' })
    mocks.fetchRegistration.mockResolvedValueOnce(found(false)).mockResolvedValueOnce({ kind: 'error' })
    const { user } = renderSearch()
    await search(user, ID)
    await people()

    await user.click(checkInButton())
    expect(await screen.findByRole('status')).toHaveTextContent('Ingreso registrado')
    expect(screen.getByRole('alert')).toHaveTextContent('No pudimos cargar la inscripción.')
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))

    await people()
    expect(mocks.setCheckIn).toHaveBeenCalledTimes(1)
  })

  it('BU-17: un error muestra el mensaje y ningún toast', async () => {
    mocks.setCheckIn.mockResolvedValue({ kind: 'error' })
    const { user } = renderSearch()
    await search(user, ID)
    await people()

    await user.click(checkInButton())

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos guardar el ingreso. Intenta de nuevo.')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})

describe('CheckInSearch · volver', () => {
  it('BU-18: tras escribir, vuelve a la búsqueda limpia', async () => {
    const { user } = renderSearch()
    await search(user, ID)
    await people()

    await user.click(screen.getByRole('button', { name: 'Volver' }))

    expect(screen.getByLabelText('RUT o ID de registro')).toHaveValue('')
    expect(mocks.startQrScanner).not.toHaveBeenCalled()
  })

  it('BU-18: tras escanear, reabre la cámara en el mismo modo', async () => {
    const { user } = renderSearch()
    await user.click(screen.getByRole('button', { name: 'Escanear carnet' }))
    await act(async () => emit('https://portal.sidiv.registrocivil.cl/docstatus?RUN=12345678-5'))
    await people()

    await user.click(screen.getByRole('button', { name: 'Volver' }))

    expect(screen.getByText('Apunta al código QR del carnet.')).toBeInTheDocument()
    expect(mocks.startQrScanner).toHaveBeenCalledTimes(2)
  })

  it('BU-18: "Volver" mientras guarda no reabre el resultado', async () => {
    let resolve: (r: { kind: 'ok' }) => void = () => {}
    mocks.setCheckIn.mockReturnValue(new Promise((r) => (resolve = r)))
    const { user } = renderSearch()
    await search(user, ID)
    await people()
    await user.click(checkInButton())

    await user.click(screen.getByRole('button', { name: 'Volver' }))
    await act(async () => resolve({ kind: 'ok' }))

    expect(screen.queryByRole('list', { name: 'Personas inscritas' })).not.toBeInTheDocument()
  })

  it('BU-20: al dejar de estar activo apaga la cámara', async () => {
    const { user, rerender } = renderSearch()
    await user.click(screen.getByRole('button', { name: 'Escanear comprobante' }))

    rerender(<CheckInSearch active={false} onSignOut={onSignOut} />)

    expect(mocks.stop).toHaveBeenCalled()
  })
})
```

- [ ] **Step 2:** `pnpm exec vitest run src/components/CheckInSearch.test.tsx` → FAIL.

- [ ] **Step 3: Implementar**

```tsx
import { useCallback, useRef, useState, type FormEvent } from 'react'
import { parseSearchInput, type ScanMode, type SearchTarget } from '../domain/adminSearch'
import { formatRegistrationDate, type RegisteredPerson } from '../domain/registrationLookup'
import { setCheckIn, type CheckInResult } from '../infra/checkIn'
import { fetchRegistration } from '../infra/registrationLookup'
import { findRegistrationIdsByRut } from '../infra/registrationSearch'
import { inputClass, primaryButton, secondaryButton } from '../ui/styles'
import { CheckInPanel } from './CheckInPanel'
import { Field } from './Field'
import { QrScannerView } from './QrScannerView'
import { RegistrationDetails } from './RegistrationDetails'
import { Toast } from './Toast'

interface Registration {
  id: string
  people: RegisteredPerson[]
}

type View =
  | { name: 'search' }
  | { name: 'scan'; mode: ScanMode }
  | { name: 'choose'; options: Registration[] }
  | { name: 'result'; registration: Registration }
  | { name: 'reload_failed'; id: string }

const NOT_FOUND = 'No encontramos una inscripción.'
const SEARCH_FAILED = 'No pudimos buscar. Intenta de nuevo.'

interface CheckInSearchProps {
  /** `false` cuando el tab está oculto: apaga la cámara. */
  active: boolean
  onSignOut: (options?: { expired?: boolean }) => void
}

/** Búsqueda por RUT, ID o QR y check-in del grupo (SPEC-010 §5.2). */
export function CheckInSearch({ active, onSignOut }: CheckInSearchProps) {
  const [view, setView] = useState<View>({ name: 'search' })
  const [query, setQuery] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [failure, setFailure] = useState<string | null>(null)
  const [searching, setSearching] = useState(false)
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null)
  const dismissToast = useCallback(() => setToast(null), [])
  const scanMode = useRef<ScanMode | null>(null)
  const inFlight = useRef(false)
  /** Cambia con "Volver": una respuesta de antes se descarta. */
  const generation = useRef(0)

  async function loadGroups(ids: string[]) {
    const results = await Promise.all(ids.map((id) => fetchRegistration(id)))
    const groups: Registration[] = []
    for (const [index, result] of results.entries()) {
      if (result.kind === 'error') return SEARCH_FAILED
      if (result.kind === 'found') groups.push({ id: ids[index], people: result.people })
    }
    return groups.length > 0 ? groups : NOT_FOUND
  }

  async function search(target: SearchTarget) {
    if (inFlight.current) return
    inFlight.current = true
    setSearching(true)
    setFailure(null)
    setView({ name: 'search' })

    let outcome: Registration[] | string
    if (target.kind === 'id') {
      outcome = await loadGroups([target.id])
    } else {
      const found = await findRegistrationIdsByRut(target.rut)
      if (found.kind === 'forbidden') {
        onSignOut({ expired: true })
        return
      }
      if (found.kind === 'found') outcome = await loadGroups(found.ids)
      else outcome = found.kind === 'not_found' ? NOT_FOUND : SEARCH_FAILED
    }

    inFlight.current = false
    setSearching(false)
    if (typeof outcome === 'string') setFailure(outcome)
    else if (outcome.length === 1) setView({ name: 'result', registration: outcome[0] })
    else setView({ name: 'choose', options: outcome })
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const target = parseSearchInput(query)
    if (!target) {
      setFieldError('Escribe un RUT o un ID de registro válido')
      return
    }
    setFieldError(undefined)
    scanMode.current = null
    void search(target)
  }

  function startScan(mode: ScanMode) {
    scanMode.current = mode
    setFailure(null)
    setFieldError(undefined)
    setView({ name: 'scan', mode })
  }

  function goBack() {
    generation.current += 1
    setQuery('')
    setFailure(null)
    setView(scanMode.current ? { name: 'scan', mode: scanMode.current } : { name: 'search' })
  }

  async function reload(id: string) {
    const current = generation.current
    const result = await fetchRegistration(id)
    if (current !== generation.current) return
    setView(
      result.kind === 'found'
        ? { name: 'result', registration: { id, people: result.people } }
        : { name: 'reload_failed', id },
    )
  }

  async function handleSetCheckIn(id: string, checked: boolean): Promise<CheckInResult> {
    const result = await setCheckIn(id, checked)
    if (result.kind !== 'ok') return result
    setToast((previous) => ({
      key: (previous?.key ?? 0) + 1,
      text: checked ? 'Ingreso registrado' : 'Ingreso deshecho',
    }))
    await reload(id)
    return result
  }

  const showingGroup = view.name === 'result' || view.name === 'choose' || view.name === 'reload_failed'

  return (
    <div className="flex flex-col gap-5">
      {showingGroup && (
        <button type="button" className={`${secondaryButton} self-start`} onClick={goBack}>
          Volver
        </button>
      )}

      {view.name === 'scan' && active && (
        <QrScannerView
          mode={view.mode}
          onTarget={(target) => void search(target)}
          onCancel={() => setView({ name: 'search' })}
        />
      )}

      {view.name === 'search' && (
        <>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button type="button" className={primaryButton} disabled={searching} onClick={() => startScan('receipt')}>
              Escanear comprobante
            </button>
            <button type="button" className={primaryButton} disabled={searching} onClick={() => startScan('idCard')}>
              Escanear carnet
            </button>
          </div>
          <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Field id="search-query" label="RUT o ID de registro" error={fieldError}>
              {(a11y) => (
                <input
                  {...a11y}
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  className={inputClass}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              )}
            </Field>
            <button type="submit" className={`${secondaryButton} self-start`} disabled={searching}>
              Buscar
            </button>
          </form>
          {searching && (
            <p role="status" className="text-muted">
              Buscando…
            </p>
          )}
          {failure && (
            <p role="alert" className="font-bold text-error">
              {failure}
            </p>
          )}
        </>
      )}

      {view.name === 'choose' && (
        <div className="flex flex-col gap-3">
          <p className="text-ink">Hay más de una inscripción con ese RUT. Elige una:</p>
          {view.options.map((option) => {
            const main = option.people.find((p) => p.isPrincipal) ?? option.people[0]
            return (
              <button
                key={option.id}
                type="button"
                className={`${secondaryButton} flex-col py-2`}
                onClick={() => setView({ name: 'result', registration: option })}
              >
                <span>{main.fullName}</span>
                <span className="text-sm font-normal">{formatRegistrationDate(main.registeredAt)}</span>
              </button>
            )
          })}
        </div>
      )}

      {view.name === 'result' && (
        <RegistrationDetails
          people={view.registration.people}
          checkIn={
            <CheckInPanel
              key={view.registration.id}
              people={view.registration.people}
              onSetCheckIn={(checked) => handleSetCheckIn(view.registration.id, checked)}
            />
          }
        />
      )}

      {view.name === 'reload_failed' && (
        <div className="flex flex-col items-start gap-4">
          <p role="alert" className="text-lg font-bold text-error">
            No pudimos cargar la inscripción.
          </p>
          <button type="button" className={primaryButton} onClick={() => void reload(view.id)}>
            Reintentar
          </button>
        </div>
      )}

      {toast && <Toast key={toast.key} message={toast.text} onDone={dismissToast} />}
    </div>
  )
}
```

- [ ] **Step 4:** mismo comando → PASS.
- [ ] **Step 5:** `git add src/components && git commit -m "feat: add check-in search for admins"`

---

### Task 6: Tabs en `AdminMenu` y documentación

**Files:** Modify `src/components/AdminMenu.tsx`, `AdminMenu.test.tsx`, `AdminPage.test.tsx`, `ExemptRegistrationCard.test.tsx`, `CLAUDE.md`, el spec (estado)

**Interfaces:** Consumes `CheckInSearch({ active, onSignOut })`.

- [ ] **Step 1: Tests que fallan.** En `AdminMenu.test.tsx`, importar `fireEvent`, y en `renderMenu` llamar `fireEvent.click(screen.getByRole('tab', { name: 'Gestión' }))` después de `render`. Agregar:

```tsx
describe('AdminMenu · tabs', () => {
  it('BU-10: Check-in por defecto; clic y flechas cambian de tab sin perder lo escrito', async () => {
    const user = userEvent.setup()
    render(<AdminMenu email={EMAIL} onSignOut={onSignOut} />)
    const checkIn = screen.getByRole('tab', { name: 'Check-in' })

    expect(checkIn).toHaveAttribute('aria-selected', 'true')
    await user.type(screen.getByLabelText('RUT o ID de registro'), '123')
    await user.click(screen.getByRole('tab', { name: 'Gestión' }))
    expect(screen.getByRole('region', { name: 'Reenviar comprobante' })).toBeInTheDocument()

    await user.keyboard('{ArrowLeft}')
    expect(checkIn).toHaveFocus()
    expect(screen.getByLabelText('RUT o ID de registro')).toHaveValue('123')
  })
})
```

En `AdminPage.test.tsx` (antes de buscar las tarjetas, líneas 74 y 83) y en el render de `ExemptRegistrationCard.test.tsx` (línea 23), hacer clic en el tab `Gestión` con `user.click(await screen.findByRole('tab', { name: 'Gestión' }))` o `fireEvent.click(screen.getByRole('tab', { name: 'Gestión' }))` según sea síncrono.

- [ ] **Step 2:** `pnpm exec vitest run src/components/AdminMenu.test.tsx` → FAIL.

- [ ] **Step 3: Implementar** en `AdminMenu.tsx`:

```tsx
const TABS = [
  { id: 'check-in', label: 'Check-in' },
  { id: 'manage', label: 'Gestión' },
] as const
type TabId = (typeof TABS)[number]['id']

export function AdminMenu({ email, onSignOut }: { email: string; onSignOut: SignOut }) {
  const [tab, setTab] = useState<TabId>('check-in')

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const next = tab === 'check-in' ? 'manage' : 'check-in'
    setTab(next)
    document.getElementById(`tab-${next}`)?.focus()
  }

  return (
    <div className="mt-6 flex flex-col gap-6">
      {/* encabezado de sesión sin cambios */}
      <div role="tablist" aria-label="Secciones" className="grid grid-cols-2 border-b border-line">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            id={`tab-${id}`}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            className={
              'min-h-12 border-b-4 font-bold focus-visible:outline-3 focus-visible:outline-brand ' +
              (tab === id ? 'border-brand text-brand' : 'border-transparent text-muted')
            }
            onClick={() => setTab(id)}
            onKeyDown={handleKeyDown}
          >
            {label}
          </button>
        ))}
      </div>
      <div id="panel-check-in" role="tabpanel" aria-labelledby="tab-check-in" hidden={tab !== 'check-in'}>
        <CheckInSearch active={tab === 'check-in'} onSignOut={onSignOut} />
      </div>
      <div id="panel-manage" role="tabpanel" aria-labelledby="tab-manage" hidden={tab !== 'manage'}>
        <div className="flex flex-col gap-6">
          <ApproveVoucherCard onSignOut={onSignOut} />
          <ResendReceiptCard onSignOut={onSignOut} />
          <ExemptRegistrationCard onSignOut={onSignOut} />
        </div>
      </div>
    </div>
  )
}
```

Importar `type KeyboardEvent` de `react` y `CheckInSearch`; actualizar el comentario del componente.

- [ ] **Step 4:** `pnpm test:run && pnpm lint && pnpm build` → todo en verde. Confirmar en la salida del build que `qr-scanner` queda en un chunk aparte.

- [ ] **Step 5: Documentación.** En `CLAUDE.md`: agregar SPEC-010 (casos `BU-`) a la lista de specs; `adminSearch` al listado de dominio; `registrationSearch.ts` y `qrScanner.ts` a infra; `CheckInSearch`, `QrScannerView`, `RegistrationDetails` y `Toast` a componentes. En el spec, `Estado: Implementado (SDD), v1. Pendiente: D-1`.

- [ ] **Step 6:** `git add src CLAUDE.md specs && git commit -m "feat: add check-in tab to admin"`

- [ ] **Step 7: Prueba manual (la hace el usuario):** criterio 3 del spec en iPhone y Android sobre un despliegue con HTTPS. Resuelve D-1.
