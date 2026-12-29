import { isRegistrationId } from './registrationLookup'
import { normalizeRut, validateRut } from './rut'

export type SearchTarget = { kind: 'id'; id: string } | { kind: 'rut'; rut: string }
export type ScanMode = 'receipt' | 'idCard'

const RECEIPT_PATH = /^\/inscripcion\/([^/]+)\/?$/

const idTarget = (value: string): SearchTarget | null =>
  isRegistrationId(value) ? { kind: 'id', id: value } : null
const rutTarget = (value: string): SearchTarget | null =>
  validateRut(value) ? { kind: 'rut', rut: normalizeRut(value) } : null

function toUrl(value: string): URL | null {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

/** Lo que el admin escribe a mano (SPEC-010 §3). */
export function parseSearchInput(value: string): SearchTarget | null {
  const text = value.trim()
  return idTarget(text) ?? rutTarget(text)
}

/** El texto de un QR. De una URL solo se extrae el dato: nunca se navega a ella. */
export function parseScannedCode(value: string, mode: ScanMode): SearchTarget | null {
  const text = value.trim()
  const url = toUrl(text)
  if (mode === 'idCard') return rutTarget(url?.searchParams.get('RUN') ?? '')
  return idTarget(url ? (RECEIPT_PATH.exec(url.pathname)?.[1] ?? '') : text)
}
