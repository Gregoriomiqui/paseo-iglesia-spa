import { describe, expect, it } from 'vitest'
import type { ConsentRecord } from './consent'
import { buildMakePayload } from './makePayload'
import { makeAdditional, makeParticipant } from './testUtils'

const VOUCHER = 'data:image/png;base64,iVBORw0KGgo='
const CONSENT: ConsentRecord = {
  privacyVersion: '2026-12-01',
  termsVersion: '2026-12-01',
  acceptedAt: '2026-11-27T15:04:05.000Z',
  imagesAuthorized: true,
}
const SUBMISSION_ID = '7f1c2a4e-0b7d-4c2e-9f4a-1d2b3c4d5e6f'

describe('buildMakePayload', () => {
  it('P-01: mapea principal + adicional sin correo ni teléfono', () => {
    const payload = buildMakePayload(
      [makeParticipant(), makeAdditional()],
      { depositMadeBy: '  María Pérez  ' },
      VOUCHER,
      CONSENT,
      SUBMISSION_ID,
    )

    expect(payload).toEqual({
      submissionId: SUBMISSION_ID,
      depositMadeBy: 'María Pérez',
      voucher: VOUCHER,
      voucherMimeType: 'image/png',
      consent: CONSENT,
      participants: [
        {
          nameAndLastName: 'María Pérez',
          rut: '12345678-5',
          age: 35,
          sex: 'femenino',
          phone: '+56912345678',
          email: 'maria@gmail.com',
          needsTransport: true,
          is_contact_principal: true,
        },
        {
          nameAndLastName: 'Tomás Pérez',
          rut: '10000013-K',
          age: 8,
          sex: 'masculino',
          phone: '+56912345678',
          email: 'maria@gmail.com',
          needsTransport: true,
          is_contact_principal: false,
        },
      ],
    })
  })

  it('P-02: normaliza RUT, teléfono y recorta correo y nombres', () => {
    const payload = buildMakePayload(
      [
        makeParticipant({
          firstName: ' María ',
          lastName: ' Pérez ',
          rut: '12.345.678-5',
          phone: '912345678',
          email: ' maria@gmail.com ',
          needsTransport: false,
        }),
      ],
      { depositMadeBy: 'María' },
      VOUCHER,
      CONSENT,
      SUBMISSION_ID,
    )

    expect(payload.participants[0]).toMatchObject({
      nameAndLastName: 'María Pérez',
      rut: '12345678-5',
      phone: '+56912345678',
      email: 'maria@gmail.com',
      needsTransport: false,
    })
  })

  it('P-07: el adicional hereda del principal solo el correo o teléfono que dejó vacío', () => {
    const payload = buildMakePayload(
      [
        makeParticipant({ phone: '9 1234 5678', email: ' maria@gmail.com ' }),
        makeAdditional({ email: 'tomas@gmail.com', phone: '' }),
        makeAdditional({ id: 'p3', rut: '11.111.111-1', email: '', phone: '987654321' }),
      ],
      { depositMadeBy: 'María' },
      VOUCHER,
      CONSENT,
      SUBMISSION_ID,
    )

    expect(payload.participants[1]).toMatchObject({ email: 'tomas@gmail.com', phone: '+56912345678' })
    expect(payload.participants[2]).toMatchObject({ email: 'maria@gmail.com', phone: '+56987654321' })
  })

  it('PV-05: copia el consentimiento tal cual al payload', () => {
    const payload = buildMakePayload([makeParticipant()], { depositMadeBy: 'María' }, VOUCHER, CONSENT, SUBMISSION_ID)

    expect(payload.consent).toEqual(CONSENT)
    expect(Object.keys(payload).sort()).toEqual(['consent', 'depositMadeBy', 'participants', 'submissionId', 'voucher', 'voucherMimeType'])
  })

  it('P-03: envía el mimetype del voucher, tomado de la data URL', () => {
    const png = buildMakePayload([makeParticipant()], { depositMadeBy: 'María' }, 'data:image/png;base64,iVBORw==', CONSENT, SUBMISSION_ID)
    const jpeg = buildMakePayload([makeParticipant()], { depositMadeBy: 'María' }, 'data:image/jpeg;base64,/9j/4AAQ', CONSENT, SUBMISSION_ID)

    expect(png.voucherMimeType).toBe('image/png')
    expect(jpeg.voucherMimeType).toBe('image/jpeg')
  })

  it('P-04: rechaza un voucher que no es una data URL base64', () => {
    expect(() => buildMakePayload([makeParticipant()], { depositMadeBy: 'María' }, 'no-es-una-data-url', CONSENT, SUBMISSION_ID)).toThrow(
      /data URL/,
    )
  })

  it('P-05: no envía el monto a Make', () => {
    const payload = buildMakePayload([makeParticipant(), makeAdditional()], { depositMadeBy: 'María' }, VOUCHER, CONSENT, SUBMISSION_ID)

    expect(payload).not.toHaveProperty('amount')
  })

  it('P-06: incluye el identificador de envío', () => {
    const payload = buildMakePayload([makeParticipant()], { depositMadeBy: 'María' }, VOUCHER, CONSENT, 'abc')

    expect(payload.submissionId).toBe('abc')
  })
})
