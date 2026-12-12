import { describe, expect, it } from 'vitest'
import { validateRut } from '../../domain/rut'
import { bankAccount, organization } from './organization'

describe('bankAccount', () => {
  it('V-30: los datos de la cuenta están completos y coinciden con la organización', () => {
    for (const [key, value] of Object.entries(bankAccount)) {
      expect(value.trim(), key).not.toBe('')
      expect(value, key).not.toMatch(/\[|POR DEFINIR|TODO|XXXX/i)
    }
    expect(bankAccount.holderName).toBe(organization.legalName)
    expect(bankAccount.holderRut).toBe(organization.rut)
    expect(validateRut(bankAccount.holderRut)).toBe(true)
    expect(bankAccount.email).toBe(organization.privacyEmail)
  })
})

describe('organization', () => {
  it('PV-03: no quedan datos vacíos ni placeholders (bloquea publicar)', () => {
    const { retentionDays, ...texts } = organization
    for (const [key, value] of Object.entries(texts)) {
      expect(value.trim(), key).not.toBe('')
      expect(value, key).not.toMatch(/\[|POR DEFINIR|TODO/i)
    }
    expect(retentionDays).toBeGreaterThan(0)
    expect(organization.privacyEmail).toMatch(/^[^@\s]+@[^@\s]+\.[^@\s]+$/)
  })
})
