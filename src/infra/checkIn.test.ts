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
  return import('./checkIn')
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

describe('setCheckIn', () => {
  it('AD-12: marca el ingreso del grupo; filas actualizadas → ok', async () => {
    respondWith({ data: 3, error: null, status: 200 })
    const { setCheckIn } = await load()

    await expect(setCheckIn(ID, true)).resolves.toEqual({ kind: 'ok' })
    expect(rpc).toHaveBeenCalledWith('check_in_registration', { p_id: ID, p_checked: true })
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal))
  })

  it('AD-12: deshacer envía p_checked false; 0 filas → not_found', async () => {
    respondWith({ data: 0, error: null, status: 200 })
    const { setCheckIn } = await load()

    await expect(setCheckIn(ID, false)).resolves.toEqual({ kind: 'not_found' })
    expect(rpc).toHaveBeenCalledWith('check_in_registration', { p_id: ID, p_checked: false })
  })

  it('AD-13: error 42501 o respuesta 401 → forbidden', async () => {
    const { setCheckIn } = await load()

    respondWith({ data: null, error: { code: '42501', message: 'forbidden' }, status: 403 })
    await expect(setCheckIn(ID, true)).resolves.toEqual({ kind: 'forbidden' })

    respondWith({ data: null, error: { code: 'PGRST301', message: 'JWT expired' }, status: 401 })
    await expect(setCheckIn(ID, true)).resolves.toEqual({ kind: 'forbidden' })
  })

  it('AD-13: otro error, excepción o respuesta no numérica → error, sin lanzar', async () => {
    const { setCheckIn } = await load()

    respondWith({ data: null, error: { code: 'PGRST202', message: 'not found' }, status: 404 })
    await expect(setCheckIn(ID, true)).resolves.toEqual({ kind: 'error' })

    respondWith({ data: '3', error: null, status: 200 })
    await expect(setCheckIn(ID, true)).resolves.toEqual({ kind: 'error' })

    abortSignal.mockRejectedValue(new DOMException('timeout', 'TimeoutError'))
    rpc.mockReturnValue({ abortSignal })
    await expect(setCheckIn(ID, true)).resolves.toEqual({ kind: 'error' })
  })

  it('AD-13: sin variables de entorno → error', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    const { setCheckIn } = await load()

    await expect(setCheckIn(ID, true)).resolves.toEqual({ kind: 'error' })
    expect(rpc).not.toHaveBeenCalled()
  })
})
