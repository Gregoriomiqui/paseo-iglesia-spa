import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { rpc, abortSignal, createClient } = vi.hoisted(() => {
  const rpc = vi.fn()
  return { rpc, abortSignal: vi.fn(), createClient: vi.fn(() => ({ rpc })) }
})

vi.mock('@supabase/supabase-js', () => ({ createClient }))

/** El cliente se guarda en el módulo: cada test importa una copia nueva. */
async function load() {
  vi.resetModules()
  return import('./transportAvailability')
}

function respondWith(result: { data: unknown; error: unknown }) {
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

describe('fetchSeatsTaken', () => {
  it('U-43: devuelve el conteo de la función transport_seats_taken', async () => {
    respondWith({ data: 65, error: null })
    const { fetchSeatsTaken } = await load()

    await expect(fetchSeatsTaken()).resolves.toBe(65)
    expect(createClient).toHaveBeenCalledWith('https://proyecto.supabase.co', 'sb_publishable_prueba', {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    expect(rpc).toHaveBeenCalledWith('transport_seats_taken')
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal))
  })

  it('U-44: sin variables de entorno devuelve null y no crea el cliente', async () => {
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '')
    const { fetchSeatsTaken } = await load()

    await expect(fetchSeatsTaken()).resolves.toBeNull()
    expect(createClient).not.toHaveBeenCalled()
  })

  it('U-44: ante un error o un valor que no es un entero ≥ 0 devuelve null', async () => {
    const { fetchSeatsTaken } = await load()

    respondWith({ data: null, error: { message: 'permission denied' } })
    await expect(fetchSeatsTaken()).resolves.toBeNull()

    respondWith({ data: '65', error: null })
    await expect(fetchSeatsTaken()).resolves.toBeNull()

    respondWith({ data: -1, error: null })
    await expect(fetchSeatsTaken()).resolves.toBeNull()

    abortSignal.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(fetchSeatsTaken()).resolves.toBeNull()
  })
})
