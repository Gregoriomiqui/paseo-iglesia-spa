import { describe, expect, it } from 'vitest'
import { FARE_ADULT, FARE_CHILD } from '../../domain/fares'
import { MAX_PARTICIPANTS } from '../../domain/participant'
import { BUS_CAPACITY, LAP_CHILD_MAX_AGE } from '../../domain/transport'
import { MAX_VOUCHER_BYTES } from '../../domain/voucher'
import { formatCLP } from '../../ui/format'
import { TRANSPORT_RULES } from '../transportRules'
import { bankAccount, organization } from './organization'
import { termsAndConditions } from './termsAndConditions'

const fullText = JSON.stringify(termsAndConditions)

/** djb2 sobre el JSON del documento: detecta cambios de contenido sin cambio de versión. */
function fingerprint(doc: unknown): string {
  const text = JSON.stringify(doc)
  let hash = 5381
  for (let i = 0; i < text.length; i++) hash = (hash * 33) ^ text.charCodeAt(i)
  return (hash >>> 0).toString(16)
}

/** Si cambias el contenido, sube `version` y actualiza esta huella en el mismo commit. */
const VERSION_FINGERPRINTS: Record<string, string> = {
  '2026-12-05': '33a1d2c3',
  '2026-12-11': '5414b262',
}

describe('termsAndConditions', () => {
  it('TC-01: tiene la estructura y las secciones en orden', () => {
    expect(termsAndConditions.id).toBe('terms')
    expect(termsAndConditions.version).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(termsAndConditions.sections.map((s) => s.id)).toEqual([
      'objeto',
      'quien-puede-inscribirse',
      'tarifas',
      'pago',
      'entrada-qr',
      'transporte',
      'cambios-devoluciones',
      'responsabilidad',
      'fotografias',
      'propiedad-uso',
      'modificaciones-contacto',
    ])
    const ids = termsAndConditions.sections.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('TC-02: las tarifas salen de fares.ts', () => {
    expect(fullText).toContain('$0')
    expect(fullText).toContain(formatCLP(FARE_CHILD))
    expect(fullText).toContain(formatCLP(FARE_ADULT))
  })

  it('TC-03: la sección de cambios y devoluciones no es un placeholder', () => {
    const section = termsAndConditions.sections.find((s) => s.id === 'cambios-devoluciones')!
    const text = [...section.paragraphs, ...(section.items ?? [])].join(' ')
    expect(text).not.toMatch(/\[|POR DEFINIR|TODO/i)
    expect(text).toContain('tesorería')
  })

  it('TC-04: menciona los límites tomados del dominio', () => {
    expect(fullText).toContain(`${MAX_PARTICIPANTS} participantes`)
    expect(fullText).toContain(`${MAX_VOUCHER_BYTES / 1024 / 1024} MB`)
  })

  it('TC-05: las reglas de transporte son las mismas que las del banner', () => {
    const section = termsAndConditions.sections.find((s) => s.id === 'transporte')!
    expect(section.items).toEqual(TRANSPORT_RULES)
  })

  it('TC-15: la sección de transporte indica el cupo del bus y la regla de los menores de 6', () => {
    const section = termsAndConditions.sections.find((s) => s.id === 'transporte')!
    const text = [...section.paragraphs, ...(section.items ?? [])].join(' ')
    expect(text).toContain(`límite de ${BUS_CAPACITY} personas`)
    expect(text).toContain(`menores de ${LAP_CHILD_MAX_AGE + 1} años viajan en el asiento de su apoderado`)
  })

  it('TC-06: ninguna sección queda vacía', () => {
    for (const s of termsAndConditions.sections) {
      expect(s.paragraphs.length + (s.items?.length ?? 0), s.id).toBeGreaterThan(0)
    }
  })

  it('TC-07: un cambio de contenido exige subir la versión', () => {
    const { version, ...rest } = termsAndConditions
    expect(VERSION_FINGERPRINTS[version], `falta la huella de la versión ${version}`).toBeDefined()
    expect(fingerprint(rest), `huella de ${version}: actualiza VERSION_FINGERPRINTS`).toBe(VERSION_FINGERPRINTS[version])
  })

  it('TC-12: informa que los cupos de transporte son limitados y los anuncia tesorería', () => {
    const section = termsAndConditions.sections.find((s) => s.id === 'transporte')!
    const text = section.paragraphs.join(' ')
    expect(text).toMatch(/cupos .* son limitados/)
    expect(text).toMatch(/tesorería/)
    expect(text).toContain(organization.privacyEmail)
  })

  it('TC-13: exige que el principal sea mayor de edad y que los menores no vayan solos', () => {
    expect(fullText).toMatch(/mayor de edad/)
    expect(fullText).toMatch(/no pueden asistir solos/)
  })

  it('TC-14: el pago es por transferencia a la cuenta de organization.ts', () => {
    const section = termsAndConditions.sections.find((s) => s.id === 'pago')!
    const text = [...section.paragraphs, ...(section.items ?? [])].join(' ')
    expect(text).toMatch(/transferencia/)
    expect(text).not.toMatch(/depósito/i)
    for (const value of [
      bankAccount.bankName,
      bankAccount.accountType,
      bankAccount.accountNumber,
      bankAccount.holderName,
      bankAccount.holderRut,
      bankAccount.email,
    ]) {
      expect(section.items, value).toContainEqual(expect.stringContaining(value))
    }
  })
})
