import { addDays, startOfDay, STORE_TIME_ZONE, type CalendarDate } from '../../shared/zoned-time.js'
import { isoDate } from '../dashboard/dashboard.rules.js'
import { ORDER_CHANNELS, type OrderChannel } from '../orders/orders.schemas.js'

/** Reglas puras de los reportes (spec 3C-1): períodos en la hora de Chile, tramos, canales y CSV. */

export const REPORT_PERIODS = ['7d', '30d', 'month', 'last_month', 'custom'] as const
export type ReportPeriodKey = (typeof REPORT_PERIODS)[number]

/** Rango máximo de un período personalizado (decisión 4: hasta 1 año, bisiestos incluidos). */
export const MAX_RANGE_DAYS = 366
export const TOP_PRODUCTS = 5
/** Hasta este largo la serie va por día; hasta `WEEKLY_MAX_DAYS`, por semana; después, por mes. */
export const DAILY_MAX_DAYS = 31
export const WEEKLY_MAX_DAYS = 92

const DAY_MS = 86_400_000
const dayNumber = (date: CalendarDate): number => Date.UTC(date.year, date.month - 1, date.day) / DAY_MS

/** `AAAA-MM-DD` → fecha de calendario, o `null` si el formato o la fecha no existen (`2026-02-30`). */
export function parseIsoDate(value: string): CalendarDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const date = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
  const utc = new Date(Date.UTC(date.year, date.month - 1, date.day))
  const real = utc.getUTCFullYear() === date.year && utc.getUTCMonth() + 1 === date.month && utc.getUTCDate() === date.day
  return real ? date : null
}

/** Días de `from` a `to`, ambos incluidos. */
export const daysInclusive = (from: CalendarDate, to: CalendarDate): number => dayNumber(to) - dayNumber(from) + 1

export const isAfter = (a: CalendarDate, b: CalendarDate): boolean => dayNumber(a) > dayNumber(b)

const firstOfMonth = (date: CalendarDate): CalendarDate => ({ year: date.year, month: date.month, day: 1 })
const nextMonth = (date: CalendarDate): CalendarDate =>
  date.month === 12 ? { year: date.year + 1, month: 1, day: 1 } : { year: date.year, month: date.month + 1, day: 1 }
const lastOfMonth = (date: CalendarDate): CalendarDate => addDays(nextMonth(date), -1)

/** Fechas de un período rápido, contadas desde `today` en la hora de Chile (decisión 4). */
export function quickRange(key: Exclude<ReportPeriodKey, 'custom'>, today: CalendarDate): { from: CalendarDate; to: CalendarDate } {
  switch (key) {
    case '7d':
      return { from: addDays(today, -6), to: today }
    case '30d':
      return { from: addDays(today, -29), to: today }
    case 'month':
      return { from: firstOfMonth(today), to: today }
    case 'last_month': {
      const to = addDays(firstOfMonth(today), -1)
      return { from: firstOfMonth(to), to }
    }
  }
}

export interface ReportRange {
  from: CalendarDate
  to: CalendarDate
  days: number
  /** Medianoche de `from` en Chile. */
  start: Date
  /** Medianoche del día siguiente a `to` en Chile (exclusivo). */
  end: Date
}

export function toRange(from: CalendarDate, to: CalendarDate, timeZone = STORE_TIME_ZONE): ReportRange {
  return {
    from,
    to,
    days: daysInclusive(from, to),
    start: startOfDay(from, timeZone),
    end: startOfDay(addDays(to, 1), timeZone),
  }
}

/** El período anterior de la misma cantidad de días, justo antes (comparación del Plan Emprendedor). */
export function previousRange(range: ReportRange, timeZone = STORE_TIME_ZONE): ReportRange {
  return toRange(addDays(range.from, -range.days), addDays(range.from, -1), timeZone)
}

export type Granularity = 'day' | 'week' | 'month'

export interface Bucket {
  start: CalendarDate
  end: CalendarDate
}

export const granularityFor = (days: number): Granularity =>
  days <= DAILY_MAX_DAYS ? 'day' : days <= WEEKLY_MAX_DAYS ? 'week' : 'month'

/** Tramos del gráfico: días, semanas de lunes a domingo o meses, recortados al período. */
export function seriesBuckets(from: CalendarDate, to: CalendarDate): { granularity: Granularity; buckets: Bucket[] } {
  const granularity = granularityFor(daysInclusive(from, to))
  const buckets: Bucket[] = []
  let start = from
  while (!isAfter(start, to)) {
    let end: CalendarDate
    if (granularity === 'day') end = start
    else if (granularity === 'week') {
      const weekday = new Date(Date.UTC(start.year, start.month - 1, start.day)).getUTCDay() // 0 = domingo
      end = addDays(start, (7 - weekday) % 7)
    } else end = lastOfMonth(start)
    if (isAfter(end, to)) end = to
    buckets.push({ start, end })
    start = addDays(end, 1)
  }
  return { granularity, buckets }
}

export interface DayTotal {
  date: string
  totalClp: number
  orders: number
}

export interface SeriesPoint {
  start: string
  end: string
  totalClp: number
  orders: number
}

/** Suma las ventas de cada día en su tramo; los tramos sin ventas quedan en 0. */
export function fillSeries(buckets: Bucket[], days: DayTotal[]): SeriesPoint[] {
  return buckets.map((bucket) => {
    const start = isoDate(bucket.start)
    const end = isoDate(bucket.end)
    const inside = days.filter((day) => day.date >= start && day.date <= end)
    return {
      start,
      end,
      totalClp: inside.reduce((sum, day) => sum + day.totalClp, 0),
      orders: inside.reduce((sum, day) => sum + day.orders, 0),
    }
  })
}

export const averageTicket = (salesClp: number, orders: number): number | null =>
  orders > 0 ? Math.round(salesClp / orders) : null

export interface ChannelTotal {
  channel: OrderChannel
  orders: number
  totalClp: number
}

export interface ChannelShare extends ChannelTotal {
  percent: number
}

/**
 * Los tres canales con su porcentaje del monto: enteros que suman 100 (método del resto mayor) o 0
 * si no hubo ventas. Ordenados por monto y, a igual monto, en el orden de `ORDER_CHANNELS`.
 */
export function channelShares(rows: ChannelTotal[]): ChannelShare[] {
  const all = ORDER_CHANNELS.map(
    (channel) => rows.find((row) => row.channel === channel) ?? { channel, orders: 0, totalClp: 0 },
  )
  const total = all.reduce((sum, row) => sum + row.totalClp, 0)
  const exact = all.map((row) => (total > 0 ? (row.totalClp * 100) / total : 0))
  const percents = exact.map(Math.floor)
  let missing = total > 0 ? 100 - percents.reduce((sum, value) => sum + value, 0) : 0
  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index)
  for (const { index } of byRemainder) {
    if (missing <= 0) break
    percents[index] = (percents[index] ?? 0) + 1
    missing -= 1
  }
  return all
    .map((row, index) => ({ ...row, percent: percents[index] ?? 0, order: index }))
    .sort((a, b) => b.totalClp - a.totalClp || a.order - b.order)
    .map(({ order: _order, ...share }) => share)
}

// ---- CSV para Excel en español (D-14); el formato está en `shared/csv.ts` ----

export const CHANNEL_LABELS: Record<OrderChannel, string> = {
  tienda_fisica: 'Tienda física',
  web: 'Vitrina web',
  whatsapp: 'WhatsApp',
}

export const STATUS_LABELS: Record<string, string> = {
  nuevo: 'Nuevo',
  en_preparacion: 'En preparación',
  despachado: 'Despachado',
  entregado: 'Entregado',
}

export const CSV_HEADER = ['Código', 'Fecha', 'Hora', 'Cliente', 'Canal', 'Estado', 'Productos', 'Total (CLP)']

export const csvFilename = (slug: string, from: CalendarDate, to: CalendarDate): string =>
  `ventas-${slug}-${isoDate(from)}-al-${isoDate(to)}.csv`
