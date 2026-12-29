import { describe, expect, it } from 'vitest'
import { parseScannedCode, parseSearchInput } from './adminSearch'

const ID = '3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70'
const RECEIPT = `https://paseo-iglesia.vercel.app/inscripcion/${ID}`
const CARD = 'https://portal.sidiv.registrocivil.cl/docstatus?RUN=12345678-5&type=CEDULA&serial=1'

describe('parseSearchInput', () => {
  it('BU-01: reconoce un UUID y un RUT', () => {
    expect(parseSearchInput(`  ${ID} `)).toEqual({ kind: 'id', id: ID })
    expect(parseSearchInput('10.000.013-k')).toEqual({ kind: 'rut', rut: '10000013-K' })
  })

  it.each(['', '   ', 'hola', '12.345.678-9'])('BU-02: "%s" → null', (value) => {
    expect(parseSearchInput(value)).toBeNull()
  })
})

describe('parseScannedCode', () => {
  it.each([RECEIPT, `${RECEIPT}/`, ID, `https://otro.sitio/inscripcion/${ID}`])('BU-03: comprobante %s', (value) => {
    expect(parseScannedCode(value, 'receipt')).toEqual({ kind: 'id', id: ID })
  })

  it.each(['https://paseo-iglesia.vercel.app/terminos', 'hola', CARD])('BU-04: %s no es comprobante', (value) => {
    expect(parseScannedCode(value, 'receipt')).toBeNull()
  })

  it('BU-05: toma el RUN del QR del carnet', () => {
    expect(parseScannedCode(CARD, 'idCard')).toEqual({ kind: 'rut', rut: '12345678-5' })
  })

  it.each([
    'https://portal.sidiv.registrocivil.cl/docstatus?type=CEDULA',
    'https://portal.sidiv.registrocivil.cl/docstatus?RUN=12345678-9',
    RECEIPT,
    '12345678-5',
  ])('BU-06: %s no es carnet', (value) => {
    expect(parseScannedCode(value, 'idCard')).toBeNull()
  })
})
