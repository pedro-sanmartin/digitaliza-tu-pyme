import { describe, expect, it } from 'vitest'
import {
  alertsHint,
  alertsLink,
  atProductLimit,
  barHeights,
  formatOrderDate,
  longDay,
  orderSummary,
  productsHint,
  salesTrend,
  shortDay,
  shortName,
  weekTotal,
} from './dashboard'

describe('shortName: el cliente abreviado (seguridad y privacidad)', () => {
  it('nombre y la inicial del apellido', () => {
    expect(shortName('Juan Pérez')).toBe('Juan P.')
    expect(shortName('  ana   maría soto ')).toBe('ana M.')
    expect(shortName('Ñuño édgar')).toBe('Ñuño É.')
  })

  it('un solo nombre queda igual; vacío dice "Cliente"', () => {
    expect(shortName('Luis')).toBe('Luis')
    expect(shortName('   ')).toBe('Cliente')
  })
})

describe('orderSummary: "Juan P. · 2 Marraqueta" (criterio 4)', () => {
  const firstItem = { name: 'Marraqueta', quantity: 2 }

  it('con un producto', () => {
    expect(orderSummary({ customerName: 'Juan Pérez', itemCount: 1, firstItem })).toBe('Juan P. · 2 Marraqueta')
  })

  it('con otros productos agrega cuántos más, en singular y plural', () => {
    expect(orderSummary({ customerName: 'Juan Pérez', itemCount: 2, firstItem })).toBe(
      'Juan P. · 2 Marraqueta y 1 producto más',
    )
    expect(orderSummary({ customerName: 'Juan Pérez', itemCount: 3, firstItem })).toBe(
      'Juan P. · 2 Marraqueta y 2 productos más',
    )
  })

  it('sin detalle, solo el cliente', () => {
    expect(orderSummary({ customerName: 'Ana Soto', itemCount: 0, firstItem: null })).toBe('Ana S.')
  })

  it('miles con formato es-CL', () => {
    expect(orderSummary({ customerName: 'Ana', itemCount: 1, firstItem: { name: 'Hallulla', quantity: 1200 } })).toBe(
      'Ana · 1.200 Hallulla',
    )
  })
})

describe('salesTrend: texto de la tendencia (decisión 2)', () => {
  it('sube o baja con el porcentaje absoluto y "vs. ayer a esta hora"', () => {
    expect(salesTrend({ todayClp: 112, comparisonClp: 100, changePercent: 12 })).toEqual({
      trend: { direction: 'up', percent: 12 },
      hint: 'vs. ayer a esta hora',
    })
    expect(salesTrend({ todayClp: 90, comparisonClp: 100, changePercent: -10 })).toEqual({
      trend: { direction: 'down', percent: 10 },
      hint: 'vs. ayer a esta hora',
    })
  })

  it('sin comparación o sin cambio, solo texto', () => {
    expect(salesTrend({ todayClp: 5, comparisonClp: 0, changePercent: null })).toEqual({ hint: 'Sin ventas ayer a esta hora' })
    expect(salesTrend({ todayClp: 5, comparisonClp: 5, changePercent: 0 })).toEqual({ hint: 'Igual que ayer a esta hora' })
  })
})

describe('productos y alertas', () => {
  it('"de 100 disponibles" y el límite del plan', () => {
    expect(productsHint({ used: 24, limit: 100, planName: 'Plan Gratuito' })).toBe('de 100 disponibles')
    expect(productsHint({ used: 1, limit: null, planName: 'Plan Pro' })).toBe('producto')
    expect(productsHint({ used: 2000, limit: null, planName: 'Plan Pro' })).toBe('productos')
    expect(atProductLimit({ used: 100, limit: 100, planName: 'Plan Gratuito' })).toBe(true)
    expect(atProductLimit({ used: 99, limit: 100, planName: 'Plan Gratuito' })).toBe(false)
    expect(atProductLimit({ used: 5000, limit: null, planName: 'Plan Pro' })).toBe(false)
  })

  it('el texto y el filtro del inventario siguen a la campana', () => {
    expect(alertsHint({ lowStock: 0, outOfStock: 0, total: 0 })).toBe('Todo con stock')
    expect(alertsHint({ lowStock: 2, outOfStock: 1, total: 3 })).toBe('1 agotado · 2 con stock bajo')
    expect(alertsHint({ lowStock: 0, outOfStock: 2, total: 2 })).toBe('2 agotados')
    expect(alertsLink({ lowStock: 2, outOfStock: 1, total: 3 })).toEqual({ name: 'inventario', query: { estado: 'stock_bajo' } })
    expect(alertsLink({ lowStock: 0, outOfStock: 2, total: 2 })).toEqual({ name: 'inventario', query: { estado: 'agotado' } })
    expect(alertsLink({ lowStock: 0, outOfStock: 0, total: 0 })).toEqual({ name: 'inventario' })
  })
})

describe('gráfico de la semana (decisión 4)', () => {
  it('los días se leen como fechas de calendario, sin correrse por la zona horaria', () => {
    expect(shortDay('2026-12-14')).toBe('Lun')
    expect(shortDay('2026-12-20')).toBe('Dom')
    expect(longDay('2026-12-18')).toBe('viernes 18 de diciembre')
    expect(longDay('2027-01-01')).toBe('viernes 1 de enero')
  })

  it('alturas en % del día con más ventas; un día pequeño se sigue viendo', () => {
    expect(barHeights([{ totalClp: 50_000 }, { totalClp: 25_000 }, { totalClp: 0 }, { totalClp: 100 }])).toEqual([
      100, 50, 0, 4,
    ])
    expect(barHeights([{ totalClp: 0 }, { totalClp: 0 }])).toEqual([0, 0])
    expect(weekTotal([{ totalClp: 1_000 }, { totalClp: 2_500 }])).toBe(3_500)
  })

  it('la fecha del pedido va en la hora de Chile y en 24 horas', () => {
    expect(formatOrderDate('2026-12-19T02:30:00.000Z')).toBe('18/12, 23:30')
  })
})
