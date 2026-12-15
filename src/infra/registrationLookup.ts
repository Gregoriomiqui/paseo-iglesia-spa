import { formatPhone } from '../domain/phone'
import type { RegisteredPerson } from '../domain/registrationLookup'
import { getSupabaseClient } from './supabaseClient'

const TIMEOUT_MS = 5_000

export type RegistrationLookupResult =
  | { kind: 'found'; people: RegisteredPerson[] }
  | { kind: 'not_found' }
  | { kind: 'error' }

const isText = (v: unknown): v is string | null => v === null || typeof v === 'string'
const isNumberOrNull = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isFinite(v))

function toPerson(row: unknown): RegisteredPerson | null {
  if (typeof row !== 'object' || row === null) return null
  const r = row as Record<string, unknown>
  if (
    !isText(r.full_name) ||
    !isText(r.rut_masked) ||
    !isText(r.payment_status) ||
    !isText(r.registered_at) ||
    !isNumberOrNull(r.age) ||
    !isNumberOrNull(r.phone) ||
    typeof r.needs_transport !== 'boolean' ||
    typeof r.is_principal !== 'boolean' ||
    typeof r.checked_in !== 'boolean'
  ) {
    return null
  }
  return {
    fullName: r.full_name ?? '',
    rutMasked: r.rut_masked ?? '***',
    age: r.age,
    needsTransport: r.needs_transport,
    isPrincipal: r.is_principal,
    phone: r.phone === null ? null : formatPhone(String(r.phone)),
    paymentStatus: r.payment_status ?? '',
    checkedIn: r.checked_in,
    registeredAt: r.registered_at ?? '',
  }
}

/** Personas de la inscripción `id`, vía la función `registration_by_id` (SPEC-007 §5.2). Nunca lanza. */
export async function fetchRegistration(id: string): Promise<RegistrationLookupResult> {
  const supabase = getSupabaseClient()
  if (!supabase) return { kind: 'error' }
  try {
    const { data, error } = await supabase
      .rpc('registration_by_id', { p_id: id })
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
    if (error || !Array.isArray(data)) return { kind: 'error' }
    if (data.length === 0) return { kind: 'not_found' }
    const people = data.map(toPerson)
    if (people.some((p) => p === null)) return { kind: 'error' }
    return { kind: 'found', people: people as RegisteredPerson[] }
  } catch {
    return { kind: 'error' }
  }
}
