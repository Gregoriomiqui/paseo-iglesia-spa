import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn(() => ({})) }))

vi.mock('@supabase/supabase-js', () => ({ createClient }))

/** El cliente se guarda en el módulo: cada test importa una copia nueva. */
async function load() {
  vi.resetModules()
  return import('./supabaseClient')
}

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://proyecto.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_prueba')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

describe('getSupabaseClient', () => {
  it('AD-01: crea un único cliente que guarda y renueva la sesión', async () => {
    const { getSupabaseClient } = await load()

    const first = getSupabaseClient()
    const second = getSupabaseClient()

    expect(first).not.toBeNull()
    expect(second).toBe(first)
    expect(createClient).toHaveBeenCalledTimes(1)
    expect(createClient).toHaveBeenCalledWith('https://proyecto.supabase.co', 'sb_publishable_prueba', {
      auth: { persistSession: true, autoRefreshToken: true },
    })
  })

  it('AD-01: sin variables devuelve null y no crea el cliente', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    const { getSupabaseClient } = await load()

    expect(getSupabaseClient()).toBeNull()
    expect(createClient).not.toHaveBeenCalled()
  })
})
