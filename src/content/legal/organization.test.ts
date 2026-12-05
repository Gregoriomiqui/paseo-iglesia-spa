import { describe, expect, it } from 'vitest'
import { organization } from './organization'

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
