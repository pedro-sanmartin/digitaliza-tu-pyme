import { describe, expect, it } from 'vitest'
import { inventoryQuery } from '../api/inventory.api'
import {
  alertFilter,
  alertMessage,
  bellLines,
  filterCount,
  formatMovementDate,
  paramsFromQuery,
  parseMinimum,
  queryFromParams,
  signedQuantity,
  validateAdjust,
  validateRestock,
} from './inventory'

/** Reglas puras de la spec 2B-2 (plan de pruebas: unitarias). */

const SUMMARY = { total: 6, inStock: 5, normal: 4, lowStock: 1, outOfStock: 1 }

describe('parámetros en la URL (alcance 1)', () => {
  it('lee la URL y tolera valores inválidos', () => {
    expect(paramsFromQuery({})).toEqual({ pagina: 1, buscar: '', estado: 'todos' })
    expect(paramsFromQuery({ estado: 'agotado', buscar: ' pan ', pagina: '2' })).toEqual({ pagina: 2, buscar: 'pan', estado: 'agotado' })
    expect(paramsFromQuery({ estado: 'mas_vendidos', pagina: '-1' })).toEqual({ pagina: 1, buscar: '', estado: 'todos' })
    expect(paramsFromQuery({ estado: ['stock_bajo', 'agotado'] }).estado).toBe('stock_bajo')
  })

  it('arma la URL y la consulta a la API sin los valores por defecto', () => {
    expect(queryFromParams({ pagina: 1, buscar: '', estado: 'todos' })).toEqual({})
    expect(queryFromParams({ pagina: 3, buscar: 'torta', estado: 'stock_bajo' })).toEqual({ pagina: '3', buscar: 'torta', estado: 'stock_bajo' })
    expect(inventoryQuery({ pagina: 1, buscar: '', estado: 'todos' })).toBe('')
    expect(inventoryQuery({ buscar: 'café & té', estado: 'agotado' })).toBe('?buscar=caf%C3%A9+%26+t%C3%A9&estado=agotado')
  })
})

describe('contadores, aviso y campana', () => {
  it('cantidad de cada filtro según el resumen ("Todos (6)", "Normal (4)"…)', () => {
    expect(['todos', 'disponible', 'stock_bajo', 'agotado'].map((f) => filterCount(f as never, SUMMARY))).toEqual([6, 4, 1, 1])
  })

  it.each([
    [{ lowStock: 0, outOfStock: 0 }, null],
    [{ lowStock: 3, outOfStock: 0 }, '3 productos con stock bajo. Revisa y repón antes de que se agoten.'],
    [{ lowStock: 1, outOfStock: 0 }, '1 producto con stock bajo. Revisa y repón antes de que se agoten.'],
    [{ lowStock: 0, outOfStock: 2 }, '2 productos agotados. Revisa y repón antes de que se agoten.'],
    [{ lowStock: 1, outOfStock: 1 }, '1 producto agotado y 1 con stock bajo. Revisa y repón antes de que se agoten.'],
  ])('aviso de %j', (summary, expected) => {
    expect(alertMessage(summary)).toBe(expected)
  })

  it('"Ver productos" lleva al stock bajo, o a agotados si solo hay agotados', () => {
    expect(alertFilter({ lowStock: 2, outOfStock: 1 })).toBe('stock_bajo')
    expect(alertFilter({ lowStock: 0, outOfStock: 1 })).toBe('agotado')
  })

  it('líneas del panel de la campana', () => {
    expect(bellLines({ lowStock: 1, outOfStock: 2, total: 3 })).toEqual([
      { filter: 'agotado', label: '2 agotados' },
      { filter: 'stock_bajo', label: '1 con stock bajo' },
    ])
    expect(bellLines({ lowStock: 0, outOfStock: 1, total: 1 })).toEqual([{ filter: 'agotado', label: '1 agotado' }])
    expect(bellLines({ lowStock: 0, outOfStock: 0, total: 0 })).toEqual([])
  })
})

describe('historial', () => {
  it('cantidad con signo y fecha en hora de Chile', () => {
    expect(signedQuantity(12)).toBe('+12')
    expect(signedQuantity(-1500)).toBe('−1.500')
    // 02:30 UTC del 19 = 23:30 del 18 en Chile (verano, UTC−3).
    expect(formatMovementDate('2026-12-19T02:30:00Z')).toMatch(/18.*dic.*2026.*23:30/)
  })
})

describe('validación de reponer, corregir y mínimo (alcance 4)', () => {
  it('reponer: entero ≥ 1, motivo opcional y sin pasar de 1.000.000', () => {
    expect(validateRestock({ quantity: '12', reason: '  ' }, 3)).toEqual({ value: { quantity: 12, reason: null } })
    expect(validateRestock({ quantity: '1.200', reason: 'Proveedor' }, 0)).toEqual({ value: { quantity: 1200, reason: 'Proveedor' } })
    expect(validateRestock({ quantity: '', reason: '' }, 0)).toEqual({ errors: { quantity: 'Ingresa cuántas unidades llegaron.' } })
    expect(validateRestock({ quantity: '0', reason: '' }, 0)).toEqual({ errors: { quantity: 'La cantidad debe ser al menos 1.' } })
    expect(validateRestock({ quantity: '2,5', reason: '' }, 0)).toEqual({
      errors: { quantity: 'Ingresa la cantidad como número entero, sin decimales.' },
    })
    expect(validateRestock({ quantity: '11', reason: '' }, 999_990)).toEqual({
      errors: { quantity: 'Con esta cantidad pasarías de 1.000.000 unidades.' },
    })
    expect('errors' in validateRestock({ quantity: '1', reason: 'x'.repeat(161) }, 0)).toBe(true)
  })

  it('corregir: valor real distinto del actual y motivo de al menos 3 caracteres', () => {
    expect(validateAdjust({ stock: '0', reason: ' Merma ' }, 4)).toEqual({ value: { stock: 0, reason: 'Merma' } })
    expect(validateAdjust({ stock: '4', reason: 'Conteo' }, 4)).toEqual({ errors: { stock: 'Ya tienes 4 unidades registradas.' } })
    expect(validateAdjust({ stock: '1', reason: 'Conteo' }, 1)).toEqual({ errors: { stock: 'Ya tienes 1 unidad registrada.' } })
    expect(validateAdjust({ stock: '7', reason: 'ab' }, 4)).toEqual({
      errors: { reason: 'Indica el motivo de la corrección (por ejemplo, "Conteo").' },
    })
    expect(validateAdjust({ stock: '-2', reason: 'Conteo' }, 4)).toEqual({
      errors: { stock: 'Ingresa el stock como número entero, sin decimales.' },
    })
  })

  it('mínimo: entero de 0 a 1.000.000', () => {
    expect(parseMinimum('0')).toEqual({ value: 0 })
    expect(parseMinimum('15')).toEqual({ value: 15 })
    expect(parseMinimum('')).toEqual({ error: 'Ingresa el stock mínimo (puede ser 0).' })
    expect(parseMinimum('1.5')).toEqual({ error: 'Ingresa el mínimo como número entero, sin decimales.' })
    expect(parseMinimum('2.000.000')).toEqual({ error: 'El mínimo no puede pasar de 1.000.000.' })
  })
})
