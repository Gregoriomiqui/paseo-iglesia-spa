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
