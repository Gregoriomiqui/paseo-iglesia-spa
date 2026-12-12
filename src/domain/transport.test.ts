import { describe, expect, it } from 'vitest'
import { BUS_CAPACITY, canRequestTransport, isBusFull, LAP_CHILD_MAX_AGE } from './transport'

describe('transport', () => {
  it('el bus tiene 65 asientos y los menores de 6 van con su apoderado', () => {
    expect(BUS_CAPACITY).toBe(65)
    expect(LAP_CHILD_MAX_AGE).toBe(5)
  })

  it('V-31: el bus está lleno con 65 o más asientos tomados', () => {
    expect(isBusFull(64)).toBe(false)
    expect(isBusFull(65)).toBe(true)
    expect(isBusFull(70)).toBe(true)
    expect(isBusFull(null)).toBe(false)
  })

  it('V-32: con el bus lleno solo los menores de 6 pueden pedir transporte', () => {
    expect(canRequestTransport(30, false)).toBe(true)
    expect(canRequestTransport(null, false)).toBe(true)
    expect(canRequestTransport(30, true)).toBe(false)
    expect(canRequestTransport(5, true)).toBe(true)
    expect(canRequestTransport(0, true)).toBe(true)
    expect(canRequestTransport(6, true)).toBe(false)
    expect(canRequestTransport(null, true)).toBe(false)
  })
})
