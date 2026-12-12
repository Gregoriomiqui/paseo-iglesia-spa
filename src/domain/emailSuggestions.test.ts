import { describe, expect, it } from 'vitest'
import { DEFAULT_EMAIL_DOMAINS, getEmailSuggestions, getEmailTypoSuggestion } from './emailSuggestions'

describe('getEmailSuggestions', () => {
  it('A-01: sin @ → []', () => {
    expect(getEmailSuggestions('jose')).toEqual([])
  })

  it('A-02: recién escrito el @ → todos los dominios', () => {
    expect(getEmailSuggestions('jose@')).toEqual(DEFAULT_EMAIL_DOMAINS.map((d) => `jose@${d}`))
    expect(DEFAULT_EMAIL_DOMAINS).toEqual([
      'gmail.com',
      'hotmail.com',
      'outlook.com',
      'yahoo.com',
      'icloud.com',
      'live.com',
    ])
  })

  it('A-03: filtra por prefijo después del @', () => {
    expect(getEmailSuggestions('jose@ya')).toEqual(['jose@yahoo.com'])
    expect(getEmailSuggestions('jose@gmail.co')).toEqual(['jose@gmail.com'])
  })

  it('A-04: dominio ya completo → []', () => {
    expect(getEmailSuggestions('jose@gmail.com')).toEqual([])
  })

  it('A-05: no distingue mayúsculas y conserva la parte local', () => {
    expect(getEmailSuggestions('JOSE@GM')).toEqual(['JOSE@gmail.com'])
    expect(getEmailSuggestions('jose@GMAIL.COM')).toEqual([])
  })

  it('sin coincidencias → []', () => {
    expect(getEmailSuggestions('jose@empresa')).toEqual([])
  })

  it('acepta dominios personalizados', () => {
    expect(getEmailSuggestions('jose@', ['iglesia.cl'])).toEqual(['jose@iglesia.cl'])
  })
})

describe('getEmailTypoSuggestion', () => {
  it('A-06: corrige una transposición', () => {
    expect(getEmailTypoSuggestion('juan@gmial.com')).toBe('juan@gmail.com')
  })

  it('A-07: corrige una letra faltante o una extensión cortada', () => {
    expect(getEmailTypoSuggestion('juan@hotmal.com')).toBe('juan@hotmail.com')
    expect(getEmailTypoSuggestion('juan@gmail.co')).toBe('juan@gmail.com')
    expect(getEmailTypoSuggestion('juan@outlok.com')).toBe('juan@outlook.com')
  })

  it('A-08: no sugiere nada si el dominio es correcto, desconocido o no hay @', () => {
    expect(getEmailTypoSuggestion('juan@gmail.com')).toBeNull()
    expect(getEmailTypoSuggestion('juan@iglesia.cl')).toBeNull()
    expect(getEmailTypoSuggestion('juan')).toBeNull()
    expect(getEmailTypoSuggestion('juan@')).toBeNull()
  })

  it('A-09: no distingue mayúsculas y conserva la parte local', () => {
    expect(getEmailTypoSuggestion('JUAN@GMIAL.COM')).toBe('JUAN@gmail.com')
    expect(getEmailTypoSuggestion('juan@GMAIL.COM')).toBeNull()
  })

  it('no sugiere si hay empate entre dos dominios', () => {
    expect(getEmailTypoSuggestion('juan@ab.com', ['abc.com', 'abd.com'])).toBeNull()
  })
})
