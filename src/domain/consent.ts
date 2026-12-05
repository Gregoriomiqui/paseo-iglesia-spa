export interface ConsentState {
  acceptedTerms: boolean
  acceptedPrivacy: boolean
  /** Photo and video authorization (SPEC-004 §2.9). Separate from the terms checkbox. */
  acceptedImages: boolean
}

/** Evidence of what the principal accepted and when. Sent to Make (SPEC-003 §5.1). */
export interface ConsentRecord {
  privacyVersion: string
  termsVersion: string
  acceptedAt: string // ISO 8601 UTC
  /** Photo and video authorization (separate checkbox). */
  imagesAuthorized: boolean
}

export type ConsentErrors = Partial<Record<keyof ConsentState, string>>

export function validateConsent(state: ConsentState): ConsentErrors {
  const errors: ConsentErrors = {}
  if (!state.acceptedPrivacy) errors.acceptedPrivacy = 'Debes aceptar la Política de Privacidad para continuar'
  if (!state.acceptedTerms) errors.acceptedTerms = 'Debes aceptar los Términos y Condiciones para continuar'
  if (!state.acceptedImages) errors.acceptedImages = 'Debes autorizar el uso de fotografías y videos para continuar'
  return errors
}

/** `now` is injected so the result is deterministic. */
export function buildConsentRecord(
  versions: { privacy: string; terms: string },
  now: Date,
  state: ConsentState,
): ConsentRecord {
  return {
    privacyVersion: versions.privacy,
    termsVersion: versions.terms,
    acceptedAt: now.toISOString(),
    imagesAuthorized: state.acceptedImages,
  }
}
