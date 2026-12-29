import type { ExemptPayload } from '../domain/exemptRegistration'
import { normalizeRut } from '../domain/rut'
import { getAccessToken } from './adminAuth'

export type AdminActionResult = { kind: 'ok' } | { kind: 'unauthorized' } | { kind: 'not_found' } | { kind: 'error' }
/** `duplicate`: Make respondió `409` porque ese RUT ya está inscrito (SPEC-009 §5). */
export type ExemptRegistrationResult = { kind: 'ok' } | { kind: 'unauthorized' } | { kind: 'duplicate' } | { kind: 'error' }

/** Igual que el registro: el escenario de Make puede tardar en responder. */
export const ADMIN_ACTION_TIMEOUT_MS = 30_000
/** Make genera el QR y envía el correo antes de responder, como en el registro público (SPEC-009 §5). */
export const EXEMPT_TIMEOUT_MS = 120_000

export interface AdminActionOptions {
  url?: string
  apiKey?: string
  timeoutMs?: number
  getToken?: () => Promise<string | null>
}

/** Qué pasó con el POST, antes de traducirlo al resultado de cada acción. */
type PostOutcome = { kind: 'response'; status: number } | { kind: 'unauthorized' } | { kind: 'error' }

/**
 * POST a un escenario de Make con la API key y el token de Supabase, que Make valida con `is_admin`
 * (SPEC-008 §3). Sin URL o API key, o sin token, no hace la petición. Sin reintento automático. Nunca lanza.
 */
async function postAction(
  url: string | undefined,
  body: unknown,
  options: AdminActionOptions,
  defaultTimeoutMs: number,
): Promise<PostOutcome> {
  const { apiKey = import.meta.env.VITE_MAKE_API_KEY, timeoutMs = defaultTimeoutMs, getToken = getAccessToken } = options
  if (!url || !apiKey) return { kind: 'error' }
  const token = await getToken()
  if (!token) return { kind: 'unauthorized' }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-make-apikey': apiKey, Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    return { kind: 'response', status: response.status }
  } catch {
    return { kind: 'error' }
  } finally {
    clearTimeout(timer)
  }
}

const isSuccess = (status: number) => status >= 200 && status < 300
const isUnauthorized = (status: number) => status === 401 || status === 403

function toAdminActionResult(outcome: PostOutcome): AdminActionResult {
  if (outcome.kind !== 'response') return outcome
  if (isSuccess(outcome.status)) return { kind: 'ok' }
  if (isUnauthorized(outcome.status)) return { kind: 'unauthorized' }
  if (outcome.status === 404) return { kind: 'not_found' }
  return { kind: 'error' }
}

/** Aprueba manualmente el pago de la inscripción `registrationId`. */
export async function approveVoucher(registrationId: string, options: AdminActionOptions = {}): Promise<AdminActionResult> {
  const url = options.url ?? import.meta.env.VITE_MAKE_APPROVE_URL
  return toAdminActionResult(await postAction(url, { registration_id: registrationId.trim() }, options, ADMIN_ACTION_TIMEOUT_MS))
}

/** Reenvía el comprobante del grupo al que pertenece `rut` (de cualquier persona del grupo). */
export async function resendReceipt(rut: string, options: AdminActionOptions = {}): Promise<AdminActionResult> {
  const url = options.url ?? import.meta.env.VITE_MAKE_RESEND_URL
  return toAdminActionResult(await postAction(url, { rut: normalizeRut(rut) }, options, ADMIN_ACTION_TIMEOUT_MS))
}

/** Inscribe a una persona eximida de pago (SPEC-009 §6). */
export async function registerExempt(
  payload: ExemptPayload,
  options: AdminActionOptions = {},
): Promise<ExemptRegistrationResult> {
  const url = options.url ?? import.meta.env.VITE_MAKE_EXEMPT_URL
  const outcome = await postAction(url, payload, options, EXEMPT_TIMEOUT_MS)
  if (outcome.kind !== 'response') return outcome
  if (isSuccess(outcome.status)) return { kind: 'ok' }
  if (isUnauthorized(outcome.status)) return { kind: 'unauthorized' }
  if (outcome.status === 409) return { kind: 'duplicate' }
  return { kind: 'error' }
}
