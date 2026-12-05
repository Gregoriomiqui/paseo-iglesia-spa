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

describe('buildMakePayload', () => {
  it('P-01: mapea principal + adicional sin correo ni teléfono', () => {
    const payload = buildMakePayload(
      [makeParticipant(), makeAdditional()],
      { depositMadeBy: '  María Pérez  ' },
      VOUCHER,
      CONSENT,
    )

    expect(payload).toEqual({
      amount: 13500,
      depositMadeBy: 'María Pérez',
      voucher: VOUCHER,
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
          phone: '',
          email: '',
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
    )

    expect(payload.participants[0]).toMatchObject({
      nameAndLastName: 'María Pérez',
      rut: '12345678-5',
      phone: '+56912345678',
      email: 'maria@gmail.com',
      needsTransport: false,
    })
  })

  it('PV-05: copia el consentimiento tal cual al payload', () => {
    const payload = buildMakePayload([makeParticipant()], { depositMadeBy: 'María' }, VOUCHER, CONSENT)

    expect(payload.consent).toEqual(CONSENT)
    expect(Object.keys(payload).sort()).toEqual(['amount', 'consent', 'depositMadeBy', 'participants', 'voucher'])
  })
})
