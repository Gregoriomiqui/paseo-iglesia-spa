import type { MakePayload } from '../domain/types'

/**
 * Tiempo máximo de espera por intento. Make revisa la imagen del comprobante antes de responder y eso
 * tarda; además el body pesa varios MB y se sube desde celulares (SPEC-005 §3.4).
 */
export const SUBMIT_TIMEOUT_MS = 120_000
/** Espera antes del reintento automático. */
export const RETRY_DELAY_MS = 2_000
/**
 * ¿El escenario de Make descarta un `submissionId` ya recibido? (SPEC-005 §3.3, D-2).
 * Mientras sea `false`, un reintento puede crear un registro duplicado: no hay reintento automático
 * y la UI no promete que reintentar sea seguro.
 */
export const MAKE_DEDUPLICATES = false
/** Reintento automático ante errores transitorios: solo si Make deduplica. */
export const AUTO_RETRY_ENABLED = MAKE_DEDUPLICATES

export type SubmitErrorKind = 'timeout' | 'network' | 'http' | 'config'

export class SubmitError extends Error {
  readonly kind: SubmitErrorKind
  readonly status?: number

  constructor(kind: SubmitErrorKind, message: string, status?: number) {
    super(message)
    this.name = 'SubmitError'
    this.kind = kind
    this.status = status
  }
}

export interface SubmitOptions {
  url?: string
  apiKey?: string
  timeoutMs?: number
  retryDelayMs?: number
  autoRetry?: boolean
  /** Se llama justo antes de esperar el reintento automático. */
  onRetry?: () => void
}

function isTransient(error: SubmitError): boolean {
  if (error.kind === 'timeout' || error.kind === 'network') return true
  const status = error.status ?? 0
  return status === 408 || status === 429 || status >= 500
}

async function attempt(payload: MakePayload, url: string, apiKey: string, timeoutMs: number): Promise<void> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-make-apikey': apiKey, 'Idempotency-Key': payload.submissionId },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
  } catch (error) {
    if (controller.signal.aborted) throw new SubmitError('timeout', `Make no respondió en ${timeoutMs / 1000} s`)
    throw new SubmitError('network', `Error de red al enviar a Make: ${String(error)}`)
  } finally {
    clearTimeout(timer)
  }
  if (!response.ok) throw new SubmitError('http', `El webhook de Make respondió ${response.status}`, response.status)
}

/**
 * POST JSON al webhook de Make, con la API key en `x-make-apikey` y `submissionId` en `Idempotency-Key`.
 * Lanza `SubmitError` si falta configuración, si vence el timeout, si falla la red o si la respuesta no es 2xx.
 * Con `autoRetry`, reintenta una vez los errores transitorios (timeout, red, 408, 429, 5xx).
 *
 * Ojo: toda variable `VITE_*` queda en el bundle público, así que la API key no es un secreto.
 */
export async function submitRegistration(payload: MakePayload, options: SubmitOptions = {}): Promise<void> {
  const {
    url = import.meta.env.VITE_MAKE_WEBHOOK_URL,
    apiKey = import.meta.env.VITE_MAKE_API_KEY,
    timeoutMs = SUBMIT_TIMEOUT_MS,
    retryDelayMs = RETRY_DELAY_MS,
    autoRetry = AUTO_RETRY_ENABLED,
    onRetry,
  } = options
  if (!url) throw new SubmitError('config', 'Falta configurar VITE_MAKE_WEBHOOK_URL')
  if (!apiKey) throw new SubmitError('config', 'Falta configurar VITE_MAKE_API_KEY')

  try {
    await attempt(payload, url, apiKey, timeoutMs)
  } catch (error) {
    if (!autoRetry || !(error instanceof SubmitError) || !isTransient(error)) throw error
    onRetry?.()
    await new Promise((resolve) => setTimeout(resolve, retryDelayMs))
    await attempt(payload, url, apiKey, timeoutMs)
  }
}
