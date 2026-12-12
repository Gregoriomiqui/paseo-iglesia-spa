/** Asientos del bus de acercamiento (SPEC-006). */
export const BUS_CAPACITY = 65
/** Edad máxima que puede viajar en el asiento de su apoderado cuando el bus está lleno. */
export const LAP_CHILD_MAX_AGE = 5
export const BUS_FULL_ERROR = 'El bus de acercamiento está lleno. Marca "No".'

/** `null` = no se pudo consultar el conteo: no se bloquea (fail-open). */
export function isBusFull(seatsTaken: number | null): boolean {
  return seatsTaken !== null && seatsTaken >= BUS_CAPACITY
}

/** Con el bus lleno, solo un menor de 6 años puede pedir transporte (va en el asiento de su apoderado). */
export function canRequestTransport(age: number | null, busFull: boolean): boolean {
  if (!busFull) return true
  return age !== null && Number.isInteger(age) && age >= 0 && age <= LAP_CHILD_MAX_AGE
}
