import { getSupabaseClient } from './supabaseClient'

const TIMEOUT_MS = 5_000

export type CheckInResult = { kind: 'ok' } | { kind: 'forbidden' } | { kind: 'not_found' } | { kind: 'error' }

/**
 * Marca (o deshace) el ingreso de todo el grupo con la función `check_in_registration`, que exige
 * una sesión de admin (SPEC-008 §2.2, §4.4). Nunca lanza.
 */
export async function setCheckIn(registrationId: string, checked: boolean): Promise<CheckInResult> {
  const supabase = getSupabaseClient()
  if (!supabase) return { kind: 'error' }
  try {
    const { data, error, status } = await supabase
      .rpc('check_in_registration', { p_id: registrationId, p_checked: checked })
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
    if (error) return error.code === '42501' || status === 401 ? { kind: 'forbidden' } : { kind: 'error' }
    if (typeof data !== 'number' || !Number.isFinite(data)) return { kind: 'error' }
    return data > 0 ? { kind: 'ok' } : { kind: 'not_found' }
  } catch {
    return { kind: 'error' }
  }
}
