import { describe, expect, it } from 'vitest'
import { isoDate } from '../../src/modules/dashboard/dashboard.rules.js'
import {
  averageTicket,
  channelShares,
  csvFilename,
  fillSeries,
  granularityFor,
  parseIsoDate,
  previousRange,
  quickRange,
  seriesBuckets,
  toRange,
} from '../../src/modules/reports/reports.rules.js'
import { SalesReportQuerySchema } from '../../src/modules/reports/reports.schemas.js'

/** Reglas puras de la spec 3C-1. */

const date = (value: string) => {
  const parsed = parseIsoDate(value)
  if (!parsed) throw new Error(`fecha inválida ${value}`)
  return parsed
}
const iso = (range: { from: Parameters<typeof isoDate>[0]; to: Parameters<typeof isoDate>[0] }) => [isoDate(range.from), isoDate(range.to)]

describe('fechas', () => {
  it('acepta solo fechas reales', () => {
    expect(parseIsoDate('2028-02-29')).toEqual({ year: 2028, month: 2, day: 29 })
    expect(parseIsoDate('2026-02-29')).toBeNull()
    expect(parseIsoDate('2026-02-30')).toBeNull()
    expect(parseIsoDate('2026-13-01')).toBeNull()
    expect(parseIsoDate('2026-1-01')).toBeNull()
  })
})

describe('períodos rápidos (decisión 4)', () => {
  const today = date('2026-03-15')

  it('7 y 30 días con hoy incluido; mes actual y mes anterior', () => {
    expect(iso(quickRange('7d', today))).toEqual(['2026-03-09', '2026-03-15'])
    expect(iso(quickRange('30d', today))).toEqual(['2026-02-14', '2026-03-15'])
    expect(iso(quickRange('month', today))).toEqual(['2026-03-01', '2026-03-15'])
    expect(iso(quickRange('last_month', today))).toEqual(['2026-02-01', '2026-02-28'])
    expect(iso(quickRange('last_month', date('2026-01-10')))).toEqual(['2025-12-01', '2025-12-31'])
    expect(iso(quickRange('last_month', date('2028-03-01')))).toEqual(['2028-02-01', '2028-02-29'])
  })

  it('los límites son medianoches de Chile, también con cambio de horario', () => {
    // Abril 2026: Chile pasa de UTC-3 a UTC-4 el domingo 5.
    const range = toRange(date('2026-04-01'), date('2026-04-07'))
    expect(range.days).toBe(7)
    expect(range.start.toISOString()).toBe('2026-04-01T03:00:00.000Z')
    expect(range.end.toISOString()).toBe('2026-04-08T04:00:00.000Z')
  })

  it('el período anterior tiene los mismos días, justo antes', () => {
    const previous = previousRange(toRange(date('2026-03-01'), date('2026-03-15')))
    expect(iso(previous)).toEqual(['2026-02-14', '2026-02-28'])
    expect(previous.days).toBe(15)
  })
})

describe('serie del gráfico', () => {
  it('por día hasta 31 días, por semana hasta 92 y por mes después', () => {
    expect(granularityFor(31)).toBe('day')
    expect(granularityFor(32)).toBe('week')
    expect(granularityFor(92)).toBe('week')
    expect(granularityFor(93)).toBe('month')
  })

  it('semanas de lunes a domingo recortadas al período', () => {
    // 2026-12-02 es miércoles.
    const { granularity, buckets } = seriesBuckets(date('2026-12-02'), date('2027-01-05'))
    expect(granularity).toBe('week')
    expect(buckets.map((bucket) => [isoDate(bucket.start), isoDate(bucket.end)])).toEqual([
      ['2026-12-02', '2026-12-06'],
      ['2026-12-07', '2026-12-13'],
      ['2026-12-14', '2026-12-20'],
      ['2026-12-21', '2026-12-27'],
      ['2026-12-28', '2027-01-03'],
      ['2027-01-04', '2027-01-05'],
    ])
  })

  it('meses recortados al período', () => {
    const { granularity, buckets } = seriesBuckets(date('2026-01-15'), date('2026-05-10'))
    expect(granularity).toBe('month')
    expect(buckets.map((bucket) => [isoDate(bucket.start), isoDate(bucket.end)])).toEqual([
      ['2026-01-15', '2026-01-31'],
      ['2026-02-01', '2026-02-28'],
      ['2026-03-01', '2026-03-31'],
      ['2026-04-01', '2026-04-30'],
      ['2026-05-01', '2026-05-10'],
    ])
  })

  it('suma los días de cada tramo y deja en 0 los tramos sin ventas', () => {
    const { buckets } = seriesBuckets(date('2026-12-14'), date('2026-12-16'))
    expect(fillSeries(buckets, [{ date: '2026-12-16', totalClp: 3000, orders: 2 }])).toEqual([
      { start: '2026-12-14', end: '2026-12-14', totalClp: 0, orders: 0 },
      { start: '2026-12-15', end: '2026-12-15', totalClp: 0, orders: 0 },
      { start: '2026-12-16', end: '2026-12-16', totalClp: 3000, orders: 2 },
    ])
  })
})

describe('indicadores', () => {
  it('ticket promedio redondeado, o null sin pedidos', () => {
    expect(averageTicket(10_000, 3)).toBe(3333)
    expect(averageTicket(0, 0)).toBeNull()
  })

  it('canales: los tres, con porcentajes enteros que suman 100', () => {
    const shares = channelShares([
      { channel: 'web', orders: 1, totalClp: 1000 },
      { channel: 'whatsapp', orders: 1, totalClp: 1000 },
      { channel: 'tienda_fisica', orders: 1, totalClp: 1000 },
    ])
    expect(shares.map((share) => share.percent)).toEqual([34, 33, 33])
    expect(shares.map((share) => share.channel)).toEqual(['web', 'whatsapp', 'tienda_fisica'])

    const partial = channelShares([{ channel: 'web', orders: 3, totalClp: 9000 }])
    expect(partial).toEqual([
      { channel: 'web', orders: 3, totalClp: 9000, percent: 100 },
      { channel: 'whatsapp', orders: 0, totalClp: 0, percent: 0 },
      { channel: 'tienda_fisica', orders: 0, totalClp: 0, percent: 0 },
    ])
    expect(channelShares([]).map((share) => share.percent)).toEqual([0, 0, 0])
  })
})

describe('CSV para Excel (D-14; el formato se prueba en inventory-rules)', () => {
  it('nombre del archivo con la tienda y el período', () => {
    expect(csvFilename('panaderia-dona-rosa', date('2026-12-01'), date('2026-12-20'))).toBe(
      'ventas-panaderia-dona-rosa-2026-12-01-al-2026-12-20.csv',
    )
  })
})

describe('query del reporte', () => {
  const issues = (query: Record<string, unknown>) => {
    const result = SalesReportQuerySchema.safeParse(query)
    return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`)
  }

  it('7 días por defecto y fechas solo con un período personalizado', () => {
    expect(SalesReportQuerySchema.parse({})).toEqual({ period: '7d' })
    expect(issues({ period: '30d', from: '2026-12-01' })).toEqual(['from: Usa las fechas solo con un período personalizado.'])
    expect(issues({ period: 'year' })).toEqual(['period: Período no válido.'])
    expect(issues({ period: '7d', extra: '1' })).toHaveLength(1)
  })

  it('un período personalizado necesita fechas reales, ordenadas y de hasta 366 días', () => {
    expect(issues({ period: 'custom', from: '2026-01-01', to: '2026-12-31' })).toEqual([])
    expect(issues({ period: 'custom' })).toEqual(['from: Indica la fecha de inicio.', 'to: Indica la fecha de término.'])
    expect(issues({ period: 'custom', from: '2026-02-30', to: '2026-03-01' })).toEqual(['from: Esa fecha no existe.'])
    expect(issues({ period: 'custom', from: '2026-03-02', to: '2026-03-01' })).toEqual([
      'to: La fecha de término debe ser igual o posterior a la de inicio.',
    ])
    expect(issues({ period: 'custom', from: '2025-01-01', to: '2026-01-02' })).toEqual([
      'to: El período puede tener como máximo 366 días.',
    ])
  })
})
