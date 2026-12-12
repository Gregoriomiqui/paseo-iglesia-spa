import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const TIMEOUT_MS = 5_000

let client: SupabaseClient | null = null

function getClient(): SupabaseClient | null {
  if (client) return client
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return null
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  return client
}

/**
 * Asientos ya tomados en el bus (filas de `public.transport`), vía la función
 * `transport_seats_taken()`. Devuelve `null` si no se pudo consultar (SPEC-006 §4).
 */
export async function fetchSeatsTaken(): Promise<number | null> {
  const supabase = getClient()
  if (!supabase) return null
  try {
    const { data, error } = await supabase.rpc('transport_seats_taken').abortSignal(AbortSignal.timeout(TIMEOUT_MS))
    if (error || typeof data !== 'number' || !Number.isInteger(data) || data < 0) return null
    return data
  } catch {
    return null
  }
}
