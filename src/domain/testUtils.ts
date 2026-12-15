import type { RegisteredPerson } from './registrationLookup'
import type { Participant } from './types'

/** Participante principal válido por defecto; sobrescribir lo necesario. */
export function makeParticipant(overrides: Partial<Participant> = {}): Participant {
  return {
    id: 'p1',
    firstName: 'María',
    lastName: 'Pérez',
    rut: '12.345.678-5',
    sex: 'femenino',
    age: 35,
    email: 'maria@gmail.com',
    phone: '+56 9 1234 5678',
    needsTransport: true,
    isPrincipal: true,
    ...overrides,
  }
}

/** Participante adicional válido, sin correo ni teléfono. */
export function makeAdditional(overrides: Partial<Participant> = {}): Participant {
  return makeParticipant({
    id: 'p2',
    firstName: 'Tomás',
    lastName: 'Pérez',
    rut: '10.000.013-K',
    sex: 'masculino',
    age: 8,
    email: '',
    phone: '',
    isPrincipal: false,
    ...overrides,
  })
}

/** Persona de una inscripción consultada por QR (SPEC-007); principal aprobado por defecto. */
export function makeRegisteredPerson(overrides: Partial<RegisteredPerson> = {}): RegisteredPerson {
  return {
    fullName: 'Ana Pérez',
    rutMasked: '12.345.***-K',
    age: 34,
    needsTransport: true,
    isPrincipal: true,
    phone: '+56 9 1234 5678',
    paymentStatus: 'APROBADO',
    checkedIn: false,
    registeredAt: '2026-12-15 00:58',
    ...overrides,
  }
}
