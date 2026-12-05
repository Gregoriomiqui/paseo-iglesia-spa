import { describe, expect, it } from 'vitest'
import { buildConsentRecord, validateConsent } from './consent'

describe('validateConsent', () => {
  it('PV-01: da error en las tres casillas cuando ninguna está marcada', () => {
    const errors = validateConsent({ acceptedTerms: false, acceptedPrivacy: false, acceptedImages: false })

    expect(errors.acceptedPrivacy).toBe('Debes aceptar la Política de Privacidad para continuar')
    expect(errors.acceptedTerms).toBe('Debes aceptar los Términos y Condiciones para continuar')
    expect(errors.acceptedImages).toBe('Debes autorizar el uso de fotografías y videos para continuar')
  })

  it('PV-01: da error solo en la casilla que falta', () => {
    expect(validateConsent({ acceptedTerms: true, acceptedPrivacy: false, acceptedImages: true })).toEqual({
      acceptedPrivacy: 'Debes aceptar la Política de Privacidad para continuar',
    })
  })

  it('PV-02: no da errores cuando las tres están marcadas', () => {
    expect(validateConsent({ acceptedTerms: true, acceptedPrivacy: true, acceptedImages: true })).toEqual({})
  })
})

describe('buildConsentRecord', () => {
  it('PV-04: arma el registro con las versiones y la hora en ISO 8601 UTC', () => {
    const record = buildConsentRecord(
      { privacy: 'v1', terms: 'v2' },
      new Date('2026-11-27T15:04:05Z'),
      { acceptedTerms: true, acceptedPrivacy: true, acceptedImages: true },
    )

    expect(record).toEqual({
      privacyVersion: 'v1',
      termsVersion: 'v2',
      acceptedAt: '2026-11-27T15:04:05.000Z',
      imagesAuthorized: true,
    })
  })

  it('PV-04: imagesAuthorized refleja la casilla de fotos y videos', () => {
    const now = new Date('2026-11-27T15:04:05Z')
    const versions = { privacy: 'v1', terms: 'v2' }

    expect(
      buildConsentRecord(versions, now, { acceptedTerms: true, acceptedPrivacy: true, acceptedImages: false })
        .imagesAuthorized,
    ).toBe(false)
  })
})
