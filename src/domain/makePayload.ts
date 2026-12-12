import { getFullName } from './participant'
import { normalizePhone } from './phone'
import { normalizeRut } from './rut'
import type { ConsentRecord } from './consent'
import type { MakePayload, Participant, PaymentData } from './types'

/** Extrae el mimetype de una data URL base64, p. ej. `"image/png"`. */
function getDataUrlMimeType(dataUrl: string): string {
  const match = /^data:([^;,]+);base64,/.exec(dataUrl)
  if (!match) throw new Error('El voucher debe ser una data URL en base64')
  return match[1]
}

function formatPhone(phone: string): string {
  const trimmed = phone.trim()
  return trimmed ? normalizePhone(trimmed) : ''
}

/**
 * Arma el body JSON para el webhook de Make. Los participantes deben estar validados.
 * Un adicional sin teléfono o sin correo lleva, en ese campo, el del principal.
 */
export function buildMakePayload(
  participants: Participant[],
  payment: Pick<PaymentData, 'depositMadeBy'>,
  voucherDataUrl: string,
  consent: ConsentRecord,
  submissionId: string,
): MakePayload {
  const principal = participants.find((p) => p.isPrincipal)
  const principalPhone = principal ? formatPhone(principal.phone) : ''
  const principalEmail = principal ? principal.email.trim() : ''
  return {
    submissionId,
    depositMadeBy: payment.depositMadeBy.trim(),
    voucher: voucherDataUrl,
    voucherMimeType: getDataUrlMimeType(voucherDataUrl),
    consent,
    participants: participants.map((p) => {
      if (p.age === null || p.sex === '' || p.needsTransport === null) {
        throw new Error(`Participante ${p.id} incompleto: validar antes de enviar`)
      }
      return {
        nameAndLastName: getFullName(p),
        rut: normalizeRut(p.rut),
        age: p.age,
        sex: p.sex,
        phone: formatPhone(p.phone) || principalPhone,
        email: p.email.trim() || principalEmail,
        needsTransport: p.needsTransport,
        is_contact_principal: p.isPrincipal,
      }
    }),
  }
}
