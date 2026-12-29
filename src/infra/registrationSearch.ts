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
