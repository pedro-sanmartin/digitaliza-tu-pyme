import { describe, expect, it } from 'vitest'
import { csvCell, toCsv } from '../../src/modules/inventory/inventory.csv.js'
import {
  AdjustBodySchema,
  ExportInventoryQuerySchema,
  ListInventoryQuerySchema,
  MinimumBodySchema,
  RestockBodySchema,
} from '../../src/modules/inventory/inventory.schemas.js'

/** Reglas puras de la spec 2B-1 (plan de pruebas: unitarias). */

const messages = (result: { success: boolean; error?: { issues: { message: string }[] } }): string[] =>
  result.error?.issues.map((issue) => issue.message) ?? []

describe('CSV para Excel en español (decisión 5)', () => {
  it('empieza con BOM, separa con punto y coma y termina cada línea con CRLF', () => {
    const csv = toCsv([
      ['Producto', 'Stock'],
      ['Pan amasado', 12],
    ])
    expect(csv).toBe('﻿Producto;Stock\r\nPan amasado;12\r\n')
  })

  it.each([
    ['Pan; integral', '"Pan; integral"'],
    ['Torta "tres leches"', '"Torta ""tres leches"""'],
    ['Dos\nlíneas', '"Dos\nlíneas"'],
    [' con espacios ', '" con espacios "'],
    ['Café con leche', 'Café con leche'],
    ['', ''],
  ])('encierra entre comillas lo que lo necesita: %j', (value, expected) => {
    expect(csvCell(value)).toBe(expected)
  })

  it.each([
    ['=HYPERLINK("http://x")', `"'=HYPERLINK(""http://x"")"`],
    ['+56 9 1234', "'+56 9 1234"],
    ['-2+3', "'-2+3"],
    ['@SUM(A1)', "'@SUM(A1)"],
    ['\tTabulado', "'\tTabulado"],
    ['\rRetorno', `"'\rRetorno"`],
  ])('neutraliza fórmulas con un apóstrofo: %j', (value, expected) => {
    expect(csvCell(value)).toBe(expected)
  })

  it('los números quedan tal cual', () => {
    expect(csvCell(0)).toBe('0')
    expect(csvCell(1_000_000)).toBe('1000000')
  })
})

describe('validación de los cuerpos', () => {
  it('reponer: cantidad entera de 1 a 1.000.000 y motivo opcional', () => {
    expect(RestockBodySchema.parse({ quantity: 12 })).toEqual({ quantity: 12, reason: null })
    expect(RestockBodySchema.parse({ quantity: 1, reason: '  ' })).toEqual({ quantity: 1, reason: null })
    expect(RestockBodySchema.parse({ quantity: 3, reason: ' Proveedor ' })).toEqual({ quantity: 3, reason: 'Proveedor' })
    expect(messages(RestockBodySchema.safeParse({ quantity: 0 }))).toEqual(['La cantidad debe ser al menos 1.'])
    expect(messages(RestockBodySchema.safeParse({ quantity: 1.5 }))).toEqual(['Ingresa la cantidad como número entero.'])
    expect(messages(RestockBodySchema.safeParse({ quantity: '5' }))).toEqual(['Ingresa la cantidad como número entero.'])
    expect(messages(RestockBodySchema.safeParse({ quantity: 1_000_001 }))).toEqual([
      'La cantidad no puede pasar de 1.000.000.',
    ])
    expect(RestockBodySchema.safeParse({ quantity: 1, reason: 'x'.repeat(161) }).success).toBe(false)
    expect(RestockBodySchema.safeParse({ quantity: 1, extra: true }).success).toBe(false)
  })

  it('corregir: stock ≥ 0 y motivo obligatorio de 3 a 160 caracteres', () => {
    expect(AdjustBodySchema.parse({ stock: 0, reason: ' Conteo ' })).toEqual({ stock: 0, reason: 'Conteo' })
    expect(messages(AdjustBodySchema.safeParse({ stock: 4 }))).toEqual(['Indica el motivo de la corrección.'])
    expect(messages(AdjustBodySchema.safeParse({ stock: 4, reason: ' ab ' }))).toEqual([
      'Indica el motivo de la corrección (al menos 3 caracteres).',
    ])
    expect(messages(AdjustBodySchema.safeParse({ stock: -1, reason: 'Merma' }))).toEqual([
      'El stock no puede ser negativo.',
    ])
  })

  it('mínimo: entero ≥ 0', () => {
    expect(MinimumBodySchema.parse({ minimumStock: 0 })).toEqual({ minimumStock: 0 })
    expect(messages(MinimumBodySchema.safeParse({ minimumStock: -3 }))).toEqual([
      'El stock mínimo no puede ser negativo.',
    ])
    expect(MinimumBodySchema.safeParse({}).success).toBe(false)
  })
})

describe('parámetros de la lista y la exportación', () => {
  it('por defecto: todos, página 1', () => {
    expect(ListInventoryQuerySchema.parse({})).toEqual({ estado: 'todos', pagina: 1 })
    expect(ListInventoryQuerySchema.parse({ estado: 'agotado', pagina: '2', buscar: ' pan ' })).toEqual({
      estado: 'agotado',
      pagina: 2,
      buscar: 'pan',
    })
  })

  it('rechaza estados desconocidos, "más vendidos" y la paginación en la exportación', () => {
    expect(messages(ListInventoryQuerySchema.safeParse({ estado: 'mas_vendidos' }))).toEqual(['Estado no válido.'])
    expect(ExportInventoryQuerySchema.parse({ estado: 'stock_bajo' })).toEqual({ estado: 'stock_bajo' })
    expect(ExportInventoryQuerySchema.safeParse({ pagina: '1' }).success).toBe(false)
  })
})
