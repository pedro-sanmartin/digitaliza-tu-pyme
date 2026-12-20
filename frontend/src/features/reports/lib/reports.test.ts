import { describe, expect, it } from 'vitest'
import type { SalesReport, SeriesPoint } from '../api/reports.api'
import {
  barLabel,
  barLongLabel,
  ordersLabel,
  periodLabel,
  queryFromRequest,
  rangeErrorsFrom,
  rankingWidths,
  requestFromQuery,
  salesTrend,
  seriesBars,
  shareLink,
  shareText,
  todayInChile,
  unitsLabel,
  validateRange,
} from './reports'

const report = (overrides: Partial<SalesReport> = {}): SalesReport => ({
  period: { key: '7d', from: '2026-12-14', to: '2026-12-20', days: 7 },
  plan: { name: 'Plan Emprendedor', advancedReports: true },
  summary: { salesClp: 335_400, orders: 41, averageTicketClp: 8_180, topProduct: { name: 'Marraqueta', units: 100 } },
  series: { granularity: 'day', points: [] },
  topProducts: [],
  comparison: null,
  channels: null,
  ...overrides,
})

const point = (start: string, end = start, totalClp = 1_000): SeriesPoint => ({ start, end, totalClp, orders: 1 })

describe('período en la URL (decisión 1)', () => {
  it('lee cada período y vuelve a 7 días con lo desconocido', () => {
    expect(requestFromQuery({})).toEqual({ period: '7d' })
    expect(requestFromQuery({ periodo: '30d' })).toEqual({ period: '30d' })
    expect(requestFromQuery({ periodo: 'este-mes' })).toEqual({ period: 'month' })
    expect(requestFromQuery({ periodo: 'mes-anterior' })).toEqual({ period: 'last_month' })
    expect(requestFromQuery({ periodo: 'anual' })).toEqual({ period: '7d' })
    expect(requestFromQuery({ periodo: ['30d', '7d'] })).toEqual({ period: '7d' })
  })

  it('el personalizado necesita dos fechas AAAA-MM-DD', () => {
    expect(requestFromQuery({ periodo: 'personalizado', desde: '2026-12-01', hasta: '2026-12-20' })).toEqual({
      period: 'custom',
      from: '2026-12-01',
      to: '2026-12-20',
    })
    expect(requestFromQuery({ periodo: 'personalizado', desde: '2026-12-01' })).toEqual({ period: '7d' })
    expect(requestFromQuery({ periodo: 'personalizado', desde: '1-12-2026', hasta: '2026-12-20' })).toEqual({ period: '7d' })
  })

  it('al revés: 7 días es la URL limpia', () => {
    expect(queryFromRequest({ period: '7d' })).toEqual({})
    expect(queryFromRequest({ period: 'last_month' })).toEqual({ periodo: 'mes-anterior' })
    expect(queryFromRequest({ period: 'custom', from: '2026-12-01', to: '2026-12-20' })).toEqual({
      periodo: 'personalizado',
      desde: '2026-12-01',
      hasta: '2026-12-20',
    })
    expect(periodLabel('month')).toBe('Este mes')
  })
})

describe('período personalizado', () => {
  const today = '2026-12-20'

  it('un rango válido no tiene errores', () => {
    expect(validateRange('2026-12-01', '2026-12-20', today)).toEqual({})
    expect(validateRange('2025-12-20', '2026-12-20', today)).toEqual({}) // 366 días
  })

  it('pide las dos fechas', () => {
    expect(validateRange('', '', today)).toEqual({ from: 'Elige la fecha de inicio.', to: 'Elige la fecha de término.' })
  })

  it('término antes del inicio, más de 366 días o en el futuro', () => {
    expect(validateRange('2026-12-20', '2026-12-01', today).to).toBe(
      'La fecha de término debe ser igual o posterior a la de inicio.',
    )
    expect(validateRange('2025-12-19', '2026-12-20', today).to).toBe('El período puede tener como máximo 366 días.')
    expect(validateRange('2026-12-01', '2026-12-21', today).to).toBe('La fecha de término no puede ser posterior a hoy.')
  })

  it('los errores de un 422 van a su campo (el primero de cada uno)', () => {
    expect(
      rangeErrorsFrom([
        { path: 'to', message: 'Primero' },
        { path: 'to', message: 'Segundo' },
        { path: 'period', message: 'Otro' },
      ]),
    ).toEqual({ to: 'Primero' })
  })

  it('hoy en Chile, no en UTC', () => {
    expect(todayInChile(new Date('2026-12-21T02:00:00.000Z'))).toBe('2026-12-20')
    expect(todayInChile(new Date('2026-12-21T04:00:00.000Z'))).toBe('2026-12-21')
  })
})

describe('indicadores', () => {
  it('salesTrend: sin comparación (plan gratuito) no hay texto', () => {
    expect(salesTrend(null)).toEqual({})
  })

  it('salesTrend: sube, baja, igual o sin ventas antes', () => {
    const comparison = { from: '2026-12-07', to: '2026-12-13', salesClp: 100 }
    expect(salesTrend({ ...comparison, changePercent: 39 })).toEqual({
      trend: { direction: 'up', percent: 39 },
      hint: 'vs. período anterior',
    })
    expect(salesTrend({ ...comparison, changePercent: -4 }).trend).toEqual({ direction: 'down', percent: 4 })
    expect(salesTrend({ ...comparison, changePercent: 0 })).toEqual({ hint: 'Igual que el período anterior' })
    expect(salesTrend({ ...comparison, changePercent: null })).toEqual({ hint: 'Sin ventas en el período anterior' })
  })

  it('unidades y pedidos en singular y plural', () => {
    expect(unitsLabel(1)).toBe('1 unidad')
    expect(unitsLabel(1_200)).toBe('1.200 unidades')
    expect(ordersLabel(1)).toBe('1 pedido')
    expect(ordersLabel(41)).toBe('41 pedidos')
  })
})

describe('gráfico (decisión 2)', () => {
  it('por día: el día de la semana hasta 7 barras, si no el número', () => {
    expect(barLabel(point('2026-12-14'), 'day', 7)).toBe('Lun')
    expect(barLabel(point('2026-12-14'), 'day', 30)).toBe('14')
    expect(barLongLabel(point('2026-12-14'), 'day')).toBe('lunes 14 de diciembre')
  })

  it('por semana: el rango corto, con los dos meses si cambian', () => {
    expect(barLabel(point('2026-12-07', '2026-12-13'), 'week', 13)).toBe('7–13 dic')
    expect(barLabel(point('2026-11-30', '2026-12-06'), 'week', 13)).toBe('30 nov–6 dic')
    expect(barLongLabel(point('2026-12-07', '2026-12-13'), 'week')).toBe('Del 7 al 13 de diciembre de 2026')
  })

  it('por mes: el mes con mayúscula y el año si el período cruza años', () => {
    expect(barLabel(point('2026-11-01', '2026-11-30'), 'month', 6)).toBe('Nov')
    expect(barLabel(point('2026-01-01', '2026-01-31'), 'month', 13, true)).toBe('Ene 26')
  })

  it('seriesBars detecta el cambio de año', () => {
    const bars = seriesBars({
      granularity: 'month',
      points: [point('2025-12-20', '2025-12-31'), point('2026-01-01', '2026-01-31')],
    })
    expect(bars.map((bar) => bar.label)).toEqual(['Dic 25', 'Ene 26'])
    expect(bars[0]).toMatchObject({ key: '2025-12-20', totalClp: 1_000, orders: 1 })
  })

  it('rankingWidths: en % del más vendido', () => {
    const product = (units: number) => ({ productId: String(units), name: 'P', units, totalClp: 0 })
    expect(rankingWidths([product(100), product(56), product(1)])).toEqual([100, 56, 4])
    expect(rankingWidths([])).toEqual([])
  })
})

describe('compartir resumen (decisión 4)', () => {
  it('período y cifras, sin datos de clientes', () => {
    expect(shareText('Panadería Doña Rosa', report())).toBe(
      'Resumen de ventas de Panadería Doña Rosa, del 14 al 20 de diciembre de 2026: $335.400 en 41 pedidos · ticket promedio $8.180 · más vendido: Marraqueta (100 unidades).',
    )
  })

  it('sin ventas lo dice', () => {
    const empty = report({ summary: { salesClp: 0, orders: 0, averageTicketClp: null, topProduct: null } })
    expect(shareText('Mi tienda', empty)).toBe('Resumen de ventas de Mi tienda, del 14 al 20 de diciembre de 2026: sin ventas.')
  })

  it('el enlace de WhatsApp lleva el texto codificado', () => {
    expect(shareLink('Hola & chao')).toBe('https://wa.me/?text=Hola%20%26%20chao')
  })
})
