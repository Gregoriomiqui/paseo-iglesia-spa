import type { Sex } from '../domain/types'

export type SubmissionStatus = 'idle' | 'submitting' | 'success' | 'error'

/** DOM ids of the consent checkboxes, in the order they appear on screen. */
export const CONSENT_FIELD_IDS = {
  acceptedPrivacy: 'consent-privacy',
  acceptedTerms: 'consent-terms',
  acceptedImages: 'consent-images',
} as const

/** DOM id of a section of a legal document (used as the anchor of the index). */
export const sectionDomId = (doc: { id: string }, sectionId: string) => `${doc.id}-${sectionId}`

/** Opciones del campo Sexo; los valores se envían tal cual a Make. */
export const SEX_OPTIONS: { value: Sex; label: string }[] = [
  { value: 'femenino', label: 'Femenino' },
  { value: 'masculino', label: 'Masculino' },
]
