import { describe, expect, it } from 'vitest'
import { formatRegistrationDate, groupPaymentStatus, isRegistrationId } from './registrationLookup'
import { makeRegisteredPerson } from './testUtils'

const UUID = '3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70'

describe('isRegistrationId', () => {
  it('RL-01: acepta un UUID, también en mayúsculas', () => {
    expect(isRegistrationId(UUID)).toBe(true)
    expect(isRegistrationId(UUID.toUpperCase())).toBe(true)
  })

  it('RL-02: rechaza lo que no es un UUID', () => {
    for (const value of ['', 'abc', 'REG-0001', UUID.replaceAll('-', ''), `${UUID}0`, ` ${UUID}`, 'g'.repeat(8) + UUID.slice(8)]) {
      expect(isRegistrationId(value), value).toBe(false)
    }
  })
})

describe('groupPaymentStatus', () => {
  it('RL-03: confirmado si todos están en APROBADO o APROBADO MANUAL', () => {
    const people = [
      makeRegisteredPerson({ paymentStatus: 'APROBADO' }),
      makeRegisteredPerson({ paymentStatus: 'APROBADO MANUAL', isPrincipal: false }),
      makeRegisteredPerson({ paymentStatus: ' aprobado ', isPrincipal: false }),
    ]
    expect(groupPaymentStatus(people)).toBe('confirmed')
  })

  it('RL-04: pendiente si alguno no está aprobado, si el valor es desconocido o si no hay personas', () => {
    const approved = makeRegisteredPerson({ paymentStatus: 'APROBADO' })
    expect(groupPaymentStatus([approved, makeRegisteredPerson({ paymentStatus: 'PENDIENTE' })])).toBe('pending')
    expect(groupPaymentStatus([approved, makeRegisteredPerson({ paymentStatus: '' })])).toBe('pending')
    expect(groupPaymentStatus([makeRegisteredPerson({ paymentStatus: 'OTRO' })])).toBe('pending')
    expect(groupPaymentStatus([])).toBe('pending')
  })
})

describe('groupPaymentStatus · EXENTO', () => {
  it('EX-18: EXENTO cuenta como pago confirmado, solo o junto a aprobados; no tapa a un pendiente', () => {
    const exempt = makeRegisteredPerson({ paymentStatus: 'EXENTO' })
    expect(groupPaymentStatus([exempt, makeRegisteredPerson({ paymentStatus: ' exento ', isPrincipal: false })])).toBe('confirmed')
    expect(groupPaymentStatus([exempt, makeRegisteredPerson({ paymentStatus: 'APROBADO', isPrincipal: false })])).toBe('confirmed')
    expect(groupPaymentStatus([exempt, makeRegisteredPerson({ paymentStatus: 'PENDIENTE', isPrincipal: false })])).toBe('pending')
  })
})

describe('formatRegistrationDate', () => {
  it('RL-05: formatea la fecha de Make sin cambiar la hora', () => {
    expect(formatRegistrationDate('2026-12-15 00:58')).toBe('15 dic 2026, 00:58')
    expect(formatRegistrationDate('2026-09-03 14:05')).toBe('3 sept 2026, 14:05')
  })

  it('RL-06: devuelve la entrada intacta si el formato no calza', () => {
    for (const value of ['', '15/12/2026', '2026-13-01 10:00', '2026-12-32 10:00', '2026-12-15 24:00', '2026-12-15']) {
      expect(formatRegistrationDate(value), value).toBe(value)
    }
  })
})
