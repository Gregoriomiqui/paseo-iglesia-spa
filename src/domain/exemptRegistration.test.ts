import { describe, expect, it } from 'vitest'
import { buildExemptPayload, validateExemptParticipant } from './exemptRegistration'
import { validateParticipant } from './participant'
import { BUS_FULL_ERROR } from './transport'
import { makeParticipant } from './testUtils'

/** Persona eximida válida: un niño de 9 años con los datos de contacto del apoderado. */
function makeExempt(overrides: Parameters<typeof makeParticipant>[0] = {}) {
  return makeParticipant({
    firstName: 'David',
    lastName: 'Pérez',
    rut: '12.345.678-5',
    sex: 'masculino',
    age: 9,
    phone: '9 4039 9854',
    email: ' apoderado@gmail.com ',
    needsTransport: true,
    isPrincipal: false,
    ...overrides,
  })
}

describe('validateExemptParticipant', () => {
  it('EX-01: una persona completa de 9 años es válida (sin edad mínima de principal)', () => {
    expect(validateExemptParticipant(makeExempt(), { busFull: false })).toEqual({})
    expect(validateExemptParticipant(makeExempt({ isPrincipal: true }), { busFull: false })).toEqual({})
  })

  it('EX-02: teléfono y email son obligatorios', () => {
    const errors = validateExemptParticipant(makeExempt({ phone: '  ', email: '' }), { busFull: false })

    expect(errors).toEqual({ phone: 'Ingresa el teléfono', email: 'Ingresa el correo' })
  })

  it('EX-03: los demás errores son los mismos del formulario público', () => {
    const person = makeExempt({ firstName: '', rut: '12.345.678-9', email: 'malo', phone: '123' })

    const errors = validateExemptParticipant(person, { busFull: false })

    expect(errors).toEqual(validateParticipant(person, [], { busFull: false }))
    expect(Object.keys(errors).sort()).toEqual(['email', 'firstName', 'phone', 'rut'])
  })

  it('EX-04: con el bus lleno solo un menor de 6 años puede marcar que viaja', () => {
    expect(validateExemptParticipant(makeExempt({ age: 9 }), { busFull: true })).toEqual({ needsTransport: BUS_FULL_ERROR })
    expect(validateExemptParticipant(makeExempt({ age: 4 }), { busFull: true })).toEqual({})
    expect(validateExemptParticipant(makeExempt({ age: 9, needsTransport: false }), { busFull: true })).toEqual({})
  })
})

describe('buildExemptPayload', () => {
  it('EX-05: arma exactamente el JSON que espera Make', () => {
    const payload = buildExemptPayload(makeExempt())

    expect(payload).toEqual({
      participants: [
        {
          nameAndLastName: 'David Pérez',
          rut: '12345678-5',
          age: 9,
          sex: 'masculino',
          phone: '+56940399854',
          email: 'apoderado@gmail.com',
          needsTransport: true,
        },
      ],
    })
  })

  it('EX-06: lanza si la persona está incompleta', () => {
    expect(() => buildExemptPayload(makeExempt({ age: null }))).toThrow()
    expect(() => buildExemptPayload(makeExempt({ sex: '' }))).toThrow()
    expect(() => buildExemptPayload(makeExempt({ needsTransport: null }))).toThrow()
  })
})
