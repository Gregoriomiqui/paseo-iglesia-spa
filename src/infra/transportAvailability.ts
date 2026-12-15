import { getSupabaseClient } from './supabaseClient'

const TIMEOUT_MS = 5_000

/**
 * Asientos ya tomados en el bus (filas de `public.transport`), vía la función
 * `transport_seats_taken()`. Devuelve `null` si no se pudo consultar (SPEC-006 §4).
 */
export async function fetchSeatsTaken(): Promise<number | null> {
  const supabase = getSupabaseClient()
  if (!supabase) return null
  try {
    const { data, error } = await supabase.rpc('transport_seats_taken').abortSignal(AbortSignal.timeout(TIMEOUT_MS))
    if (error || typeof data !== 'number' || !Number.isInteger(data) || data < 0) return null
    return data
  } catch {
    return null
  }
}
