import { normalizeRut } from '../domain/rut'
import { getAccessToken } from './adminAuth'

export type AdminActionResult = { kind: 'ok' } | { kind: 'unauthorized' } | { kind: 'not_found' } | { kind: 'error' }

/** Igual que el registro: el escenario de Make puede tardar en responder. */
export const ADMIN_ACTION_TIMEOUT_MS = 30_000

export interface AdminActionOptions {
  url?: string
  apiKey?: string
  timeoutMs?: number
  getToken?: () => Promise<string | null>
}

function toResult(status: number): AdminActionResult {
  if (status >= 200 && status < 300) return { kind: 'ok' }
  if (status === 401 || status === 403) return { kind: 'unauthorized' }
  if (status === 404) return { kind: 'not_found' }
  return { kind: 'error' }
}

/**
 * POST a un escenario de Make con la API key y el token de Supabase, que Make valida con `is_admin`
 * (SPEC-008 §3). Sin reintento automático. Nunca lanza.
 */
async function postAction(
  url: string | undefined,
  body: Record<string, string>,
  options: AdminActionOptions,
): Promise<AdminActionResult> {
  const { apiKey = import.meta.env.VITE_MAKE_API_KEY, timeoutMs = ADMIN_ACTION_TIMEOUT_MS, getToken = getAccessToken } = options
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
    return toResult(response.status)
  } catch {
    return { kind: 'error' }
  } finally {
    clearTimeout(timer)
  }
}

/** Aprueba manualmente el pago de la inscripción `registrationId`. */
export function approveVoucher(registrationId: string, options: AdminActionOptions = {}): Promise<AdminActionResult> {
  const url = options.url ?? import.meta.env.VITE_MAKE_APPROVE_URL
  return postAction(url, { registration_id: registrationId.trim() }, options)
}

/** Reenvía el comprobante del grupo al que pertenece `rut` (de cualquier persona del grupo). */
export function resendReceipt(rut: string, options: AdminActionOptions = {}): Promise<AdminActionResult> {
  const url = options.url ?? import.meta.env.VITE_MAKE_RESEND_URL
  return postAction(url, { rut: normalizeRut(rut) }, options)
}
