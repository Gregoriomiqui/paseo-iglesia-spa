import { getFullName, validateParticipant } from './participant'
import { normalizePhone } from './phone'
import { normalizeRut } from './rut'
import type { Participant, ParticipantErrors, Sex } from './types'

/** Body que espera el escenario de Make de inscripción eximida (SPEC-009 §5). Siempre una persona. */
export interface ExemptPayload {
  participants: [
    {
      nameAndLastName: string
      rut: string
      age: number
      sex: Sex
      phone: string
      email: string
      needsTransport: boolean
    },
  ]
}

/**
 * Mismas reglas que el formulario público, sin la edad mínima del principal (puede ser un menor),
 * y con teléfono y email obligatorios: ahí llega el comprobante con el QR (SPEC-009 §2).
 */
export function validateExemptParticipant(p: Participant, { busFull }: { busFull: boolean }): ParticipantErrors {
  const errors = validateParticipant({ ...p, isPrincipal: false }, [], { busFull })
  if (!p.phone.trim()) errors.phone = 'Ingresa el teléfono'
  if (!p.email.trim()) errors.email = 'Ingresa el correo'
  return errors
}

/** Lanza si la persona está incompleta: hay que validar antes de enviar. */
export function buildExemptPayload(p: Participant): ExemptPayload {
  if (p.age === null || p.sex === '' || p.needsTransport === null) {
    throw new Error('Persona eximida incompleta: validar antes de enviar')
  }
  return {
    participants: [
      {
        nameAndLastName: getFullName(p),
        rut: normalizeRut(p.rut),
        age: p.age,
        sex: p.sex,
        phone: normalizePhone(p.phone.trim()),
        email: p.email.trim(),
        needsTransport: p.needsTransport,
      },
    ],
  }
}
