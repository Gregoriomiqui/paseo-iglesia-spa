import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { rpc, abortSignal, createClient } = vi.hoisted(() => {
  const rpc = vi.fn()
  return { rpc, abortSignal: vi.fn(), createClient: vi.fn(() => ({ rpc })) }
})

vi.mock('@supabase/supabase-js', () => ({ createClient }))

const ID = '3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70'

/** El cliente se guarda en el módulo: cada test importa una copia nueva. */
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
