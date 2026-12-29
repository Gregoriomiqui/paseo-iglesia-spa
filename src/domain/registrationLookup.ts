/** Persona de una inscripción, tal como la muestra la página del QR (SPEC-007 §4). */
export interface RegisteredPerson {
  fullName: string
  rutMasked: string
  age: number | null
  needsTransport: boolean
  isPrincipal: boolean
  /** "+56 9 XXXX XXXX", o el valor crudo si no es un móvil válido; `null` si no es el contacto principal. */
  phone: string | null
  /** Valor de `ESTADO_PAGO` en mayúsculas. */
  paymentStatus: string
  checkedIn: boolean
  /** `FECHA_INSCRIPCION` tal como viene de la tabla. */
  registeredAt: string
}

export type GroupPaymentStatus = 'confirmed' | 'pending'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** `EXENTO`: inscripción eximida de pago por un admin (SPEC-009 D-2). */
const APPROVED = new Set(['APROBADO', 'APROBADO MANUAL', 'EXENTO'])
const MAKE_DATE = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic']

export function isRegistrationId(value: string): boolean {
  return UUID.test(value)
}

/** 'confirmed' solo si hay al menos una persona y todas están en APROBADO, APROBADO MANUAL o EXENTO. */
export function groupPaymentStatus(people: RegisteredPerson[]): GroupPaymentStatus {
  const allApproved = people.length > 0 && people.every((p) => APPROVED.has(p.paymentStatus.trim().toUpperCase()))
  return allApproved ? 'confirmed' : 'pending'
}

/** "2026-12-15 00:58" → "15 dic 2026, 00:58" (hora de Chile, sin convertir). */
export function formatRegistrationDate(value: string): string {
  const match = MAKE_DATE.exec(value)
  if (!match) return value
  const [, year, month, day, hour, minute] = match
  const m = Number(month)
  const d = Number(day)
  if (m < 1 || m > 12 || d < 1 || d > 31 || Number(hour) > 23 || Number(minute) > 59) return value
  return `${d} ${MONTHS[m - 1]} ${year}, ${hour}:${minute}`
}
