import { BUS_CAPACITY, LAP_CHILD_MAX_AGE } from '../domain/transport'

/** Única fuente de las condiciones de transporte: la usan el banner y los Términos y Condiciones. */
export const TRANSPORT_RULES = [
  `El bus de acercamiento tiene un límite de ${BUS_CAPACITY} personas.`,
  'Salida única desde la iglesia, directo al recinto y sin paradas en el camino.',
  'El regreso tampoco tiene paradas intermedias: la única parada es la iglesia.',
  'La hora de salida se avisará en los servicios de la iglesia antes del paseo, y también el mismo día o el día anterior.',
  `Si no quedan asientos en el bus, los menores de ${LAP_CHILD_MAX_AGE + 1} años viajan en el asiento de su apoderado.`,
]
