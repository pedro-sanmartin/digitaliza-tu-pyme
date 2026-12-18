import { describe, expect, it } from 'vitest'
import {
  hasProductInput,
  isChileanMobile,
  parseWholeNumber,
  validateIdentity,
  validatePayments,
  validateProduct,
} from './validation'

describe('isChileanMobile', () => {
  it.each(['912345678', '9 1234 5678', '9-1234-5678', ' 9 1234 5678 '])('acepta %s', (value) => {
    expect(isChileanMobile(value)).toBe(true)
  })

  it.each(['', '812345678', '91234567', '9123456789', '+56912345678', '9 1234 567a'])('rechaza %s', (value) => {
    expect(isChileanMobile(value)).toBe(false)
  })
})

describe('validateIdentity (paso 1)', () => {
  it('sin errores con datos válidos', () => {
    expect(validateIdentity({ name: 'Panadería Doña Rosa', category: 'panaderia', whatsapp: '9 1234 5678' })).toEqual({})
  })

  it('marca cada campo con su mensaje', () => {
    expect(validateIdentity({ name: ' x ', category: '', whatsapp: '' })).toEqual({
      name: 'Ingresa el nombre de tu negocio.',
      category: 'Selecciona un rubro.',
      whatsapp: 'Ingresa tu teléfono de WhatsApp.',
    })
    expect(validateIdentity({ name: 'a'.repeat(141), category: 'minería', whatsapp: '123' })).toEqual({
      name: 'El nombre es demasiado largo (máximo 140 caracteres).',
      category: 'Selecciona un rubro.',
      whatsapp: 'Ingresa un celular chileno de 9 dígitos que empiece con 9.',
    })
  })
})

describe('parseWholeNumber (montos enteros en CLP, RB-07)', () => {
  it.each([
    ['2500', 2500],
    ['2.500', 2500],
    ['2 500', 2500],
    [' 0 ', 0],
    ['1.234.567', 1234567],
  ])('%s → %d', (value, expected) => {
    expect(parseWholeNumber(value)).toBe(expected)
  })

  it.each(['', '2,5', '10.5', '2.50', '1.2345', '-1', '12a', '1e3', '1234567890'])('rechaza %s', (value) => {
    expect(parseWholeNumber(value)).toBeNull()
  })
})

describe('validateProduct (paso 3)', () => {
  it('convierte precio y stock', () => {
    expect(validateProduct({ name: ' Marraqueta ', price: '2.500', stock: '10' })).toEqual({
      errors: {},
      value: { name: 'Marraqueta', priceClp: 2500, stock: 10 },
    })
  })

  it('errores por campo', () => {
    expect(validateProduct({ name: '', price: '', stock: '' }).errors).toEqual({
      name: 'Ingresa el nombre del producto.',
      price: 'Ingresa el precio.',
      stock: 'Ingresa cuántas unidades tienes (puede ser 0).',
    })
    const result = validateProduct({ name: 'Pan', price: '2,5', stock: '1.5x' })
    expect(result.value).toBeUndefined()
    expect(result.errors).toEqual({
      price: 'Ingresa el precio en pesos, sin decimales (por ejemplo, 2.500).',
      stock: 'Ingresa un número entero, sin decimales.',
    })
    expect(validateProduct({ name: 'Pan', price: '100.000.000', stock: '2.000.000' }).errors).toEqual({
      price: 'El precio es demasiado alto.',
      stock: 'El stock es demasiado alto.',
    })
  })

  it('hasProductInput detecta si se escribió algo', () => {
    expect(hasProductInput({ name: ' ', price: '', stock: '' })).toBe(false)
    expect(hasProductInput({ name: '', price: '1', stock: '' })).toBe(true)
  })
})

describe('validatePayments (paso 4)', () => {
  it('exige al menos una forma de pago', () => {
    expect(validatePayments([])).toEqual({ paymentMethods: 'Elige al menos una forma de recibir pagos.' })
    expect(validatePayments(['efectivo'])).toEqual({})
  })
})
