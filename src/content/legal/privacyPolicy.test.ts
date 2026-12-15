import { describe, expect, it } from 'vitest'
import { organization } from './organization'
import { privacyPolicy } from './privacyPolicy'

const fullText = JSON.stringify(privacyPolicy)

describe('privacyPolicy', () => {
  it('PV-06: tiene la estructura y las 9 secciones en orden', () => {
    expect(privacyPolicy.id).toBe('privacy')
    expect(privacyPolicy.version).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(privacyPolicy.sections.map((s) => s.id)).toEqual([
      'responsable',
      'datos',
      'finalidades',
      'sensibles-menores',
      'destinatarios',
      'transferencia-conservacion',
      'derechos',
      'cookies-seguridad',
      'vigencia',
    ])
    const ids = privacyPolicy.sections.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('PV-07: menciona finalidades, derechos, contacto, terceros y conservación', () => {
    for (const text of [
      'gestionar la inscripción',
      'validar el pago',
      'entrada digital',
      'contactar',
      'fotografías y videos',
      'acceso',
      'rectificación',
      'supresión',
      'oposición',
      'portabilidad',
      'bloqueo',
      'Make',
      'Google Sheets',
      'Google Fonts',
      'inteligencia artificial',
      'Gemini',
      'proveedor de correo',
      'Gmail',
      'Agencia de Protección de Datos Personales',
      organization.privacyEmail,
      organization.legalName,
      organization.rut,
      `${organization.retentionDays} días`,
    ]) {
      expect(fullText.toLowerCase(), text).toContain(text.toLowerCase())
    }
  })

  it('PV-07: declara que no accede a datos de cuentas de Google', () => {
    expect(fullText).toMatch(/no solicita ni accede a datos de cuentas de Google/)
  })

  it('PV-27: explica que un adicional sin correo o teléfono usa los del principal', () => {
    const datos = JSON.stringify(privacyPolicy.sections.find((s) => s.id === 'datos'))
    expect(datos).toMatch(/sin correo o teléfono se registra con los del participante principal/)
  })

  it('ninguna sección queda vacía', () => {
    for (const s of privacyPolicy.sections) {
      expect(s.paragraphs.length + (s.items?.length ?? 0), s.id).toBeGreaterThan(0)
    }
  })

  it('PV-28: las finalidades declaran la página del código QR y qué muestra', () => {
    const items = privacyPolicy.sections.find((s) => s.id === 'finalidades')?.items ?? []
    const qrPage = items.find((item) => item.includes('página que abre el código QR'))
    expect(qrPage).toBeDefined()
    expect(qrPage).toContain('RUT parcial')
    expect(qrPage).toContain('teléfono del participante principal')
    expect(qrPage).toContain('no lo compartas')
  })

  it('PV-29: Supabase figura entre los destinatarios', () => {
    const items = privacyPolicy.sections.find((s) => s.id === 'destinatarios')?.items ?? []
    expect(items.some((item) => item.startsWith('Supabase'))).toBe(true)
  })
})
