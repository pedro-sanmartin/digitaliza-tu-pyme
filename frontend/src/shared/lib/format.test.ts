import { describe, expect, it } from 'vitest'
import { formatCLP, formatNumber } from './format'

describe('formatCLP (RB-07)', () => {
  it('formatea con signo peso y punto de miles', () => {
    expect(formatCLP(1500)).toBe('$1.500')
    expect(formatCLP(9990)).toBe('$9.990')
    expect(formatCLP(1234567)).toBe('$1.234.567')
  })

  it('formatea el cero', () => {
    expect(formatCLP(0)).toBe('$0')
  })

  it('no muestra decimales', () => {
    expect(formatCLP(1500.4)).toBe('$1.500')
  })

  it('rechaza valores no finitos', () => {
    expect(() => formatCLP(Number.NaN)).toThrow(RangeError)
    expect(() => formatCLP(Number.POSITIVE_INFINITY)).toThrow(RangeError)
  })
})

describe('formatNumber', () => {
  it('usa el separador de miles es-CL', () => {
    expect(formatNumber(1234)).toBe('1.234')
    expect(formatNumber(0)).toBe('0')
  })

  it('rechaza valores no finitos', () => {
    expect(() => formatNumber(Number.NaN)).toThrow(RangeError)
  })
})
