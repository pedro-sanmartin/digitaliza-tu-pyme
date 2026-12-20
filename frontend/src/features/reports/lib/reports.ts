import type { LocationQuery, LocationQueryRaw } from 'vue-router'
import { dayParts, longDay, rangeText, shortDay, shortMonth } from '@/shared/lib/calendar'
import { formatCLP, formatNumber } from '@/shared/lib/format'
import type { KpiTrend, SalesBar } from '@/shared/ui'
import type { ApiPeriod, Granularity, ReportChannel, ReportRequest, SalesReport, SeriesPoint } from '../api/reports.api'

/** Textos y cálculos de Reportes (spec 3C-2). Funciones puras, con pruebas unitarias. */

// ---- Período en la URL (decisión 1) ----

export const PERIOD_OPTIONS: readonly { key: ApiPeriod; label: string }[] = [
  { key: '7d', label: '7 días' },
  { key: '30d', label: '30 días' },
  { key: 'month', label: 'Este mes' },
  { key: 'last_month', label: 'Mes anterior' },
  { key: 'custom', label: 'Personalizado' },
]

const URL_VALUES: Record<ApiPeriod, string> = {
  '7d': '7d',
  '30d': '30d',
  month: 'este-mes',
  last_month: 'mes-anterior',
  custom: 'personalizado',
}

export const DEFAULT_REQUEST: ReportRequest = { period: '7d' }
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

const single = (value: LocationQuery[string]): string | null => (typeof value === 'string' ? value : null)

/** `?periodo=30d` → `{ period: '30d' }`. Lo desconocido o incompleto vuelve a 7 días. */
export function requestFromQuery(query: LocationQuery): ReportRequest {
  const value = single(query.periodo)
  const period = (Object.keys(URL_VALUES) as ApiPeriod[]).find((key) => URL_VALUES[key] === value)
  if (!period) return DEFAULT_REQUEST
  if (period !== 'custom') return { period }
  const from = single(query.desde)
  const to = single(query.hasta)
  return from && to && ISO_DATE.test(from) && ISO_DATE.test(to) ? { period, from, to } : DEFAULT_REQUEST
}

/** Al revés: 7 días es la URL limpia (`/reportes`). */
export function queryFromRequest(request: ReportRequest): LocationQueryRaw {
  if (request.period === '7d') return {}
  if (request.period === 'custom') return { periodo: URL_VALUES.custom, desde: request.from, hasta: request.to }
  return { periodo: URL_VALUES[request.period] }
}

export const periodLabel = (period: ApiPeriod): string =>
  PERIOD_OPTIONS.find((option) => option.key === period)?.label ?? ''

// ---- Período personalizado (replica el esquema de 3C-1; el servidor manda) ----

export const MAX_RANGE_DAYS = 366

const todayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Santiago',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Hoy en Chile como `AAAA-MM-DD` (el máximo de "Hasta"). */
export function todayInChile(now: Date = new Date()): string {
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    todayFormatter.formatToParts(now).find((entry) => entry.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

const dayNumber = (date: string): number => {
  const { year, month, day } = dayParts(date)
  return Date.UTC(year, month - 1, day) / 86_400_000
}

export interface RangeErrors {
  from?: string
  to?: string
}

export function validateRange(from: string, to: string, today: string): RangeErrors {
  const errors: RangeErrors = {}
  if (!ISO_DATE.test(from)) errors.from = 'Elige la fecha de inicio.'
  if (!ISO_DATE.test(to)) errors.to = 'Elige la fecha de término.'
  if (errors.from || errors.to) return errors
  if (dayNumber(from) > dayNumber(to)) errors.to = 'La fecha de término debe ser igual o posterior a la de inicio.'
  else if (dayNumber(to) - dayNumber(from) + 1 > MAX_RANGE_DAYS) {
    errors.to = `El período puede tener como máximo ${MAX_RANGE_DAYS} días.`
  } else if (dayNumber(to) > dayNumber(today)) errors.to = 'La fecha de término no puede ser posterior a hoy.'
  return errors
}

/** Errores de un 422 de la API en los campos "Desde" y "Hasta". */
export function rangeErrorsFrom(errors: { path: string; message: string }[]): RangeErrors {
  const result: RangeErrors = {}
  for (const error of errors) {
    if (error.path === 'from' && !result.from) result.from = error.message
    if (error.path === 'to' && !result.to) result.to = error.message
  }
  return result
}

// ---- Indicadores ----

export interface SalesTrend {
  trend?: KpiTrend
  hint?: string
}

/** Variación contra el período anterior (Plan Emprendedor); sin comparación no hay texto. */
export function salesTrend(comparison: SalesReport['comparison']): SalesTrend {
  if (!comparison) return {}
  const { changePercent } = comparison
  if (changePercent === null) return { hint: 'Sin ventas en el período anterior' }
  if (changePercent === 0) return { hint: 'Igual que el período anterior' }
  return {
    trend: { direction: changePercent > 0 ? 'up' : 'down', percent: Math.abs(changePercent) },
    hint: 'vs. período anterior',
  }
}

export const unitsLabel = (units: number): string => `${formatNumber(units)} ${units === 1 ? 'unidad' : 'unidades'}`
export const ordersLabel = (orders: number): string => `${formatNumber(orders)} ${orders === 1 ? 'pedido' : 'pedidos'}`

// ---- Gráfico (decisión 2) ----

/** Bajo la barra: "Lun" (hasta 7 días), "14" (día), "7–13 dic" (semana), "Nov" o "Nov 26" (mes). */
export function barLabel(point: SeriesPoint, granularity: Granularity, count: number, multiYear = false): string {
  const start = dayParts(point.start)
  const end = dayParts(point.end)
  if (granularity === 'day') return count <= 7 ? shortDay(point.start) : String(start.day)
  if (granularity === 'week') {
    return start.month === end.month
      ? `${start.day}–${end.day} ${shortMonth(end.month)}`
      : `${start.day} ${shortMonth(start.month)}–${end.day} ${shortMonth(end.month)}`
  }
  const name = shortMonth(start.month)
  const label = name.charAt(0).toLocaleUpperCase('es-CL') + name.slice(1)
  return multiYear ? `${label} ${String(start.year).slice(2)}` : label
}

/** En la tabla accesible: "lunes 14 de diciembre" o "Del 7 al 13 de diciembre de 2026". */
export const barLongLabel = (point: SeriesPoint, granularity: Granularity): string =>
  granularity === 'day' ? longDay(point.start) : rangeText(point.start, point.end)

export const PERIOD_HEADERS: Record<Granularity, string> = { day: 'Día', week: 'Semana', month: 'Mes' }

export function seriesBars(series: SalesReport['series']): SalesBar[] {
  const { points, granularity } = series
  const first = points[0]
  const last = points.at(-1)
  const multiYear = first !== undefined && last !== undefined && dayParts(first.start).year !== dayParts(last.end).year
  return points.map((point) => ({
    key: point.start,
    label: barLabel(point, granularity, points.length, multiYear),
    longLabel: barLongLabel(point, granularity),
    totalClp: point.totalClp,
    orders: point.orders,
  }))
}

/** Ancho de cada barra del ranking en % del más vendido (por unidades). */
export function rankingWidths(products: SalesReport['topProducts']): number[] {
  const max = Math.max(0, ...products.map((product) => product.units))
  return products.map((product) => (max > 0 ? Math.max(4, Math.round((product.units / max) * 100)) : 0))
}

// ---- Canales ----

export const CHANNEL_LABELS: Record<ReportChannel, string> = {
  tienda_fisica: 'Tienda física',
  web: 'Vitrina web',
  whatsapp: 'WhatsApp',
}

/** Clases del tema para cada canal (D-13: sin colores literales). */
export const CHANNEL_COLORS: Record<ReportChannel, { stroke: string; fill: string }> = {
  tienda_fisica: { stroke: 'stroke-primary', fill: 'bg-primary' },
  web: { stroke: 'stroke-secondary', fill: 'bg-secondary' },
  whatsapp: { stroke: 'stroke-outline', fill: 'bg-outline' },
}

// ---- Compartir resumen (decisión 4 y decisión 5 de 3C-1) ----

/** Texto para WhatsApp: período y cifras, sin datos de clientes. */
export function shareText(storeName: string, report: SalesReport): string {
  const range = rangeText(report.period.from, report.period.to)
  const period = range.charAt(0).toLocaleLowerCase('es-CL') + range.slice(1)
  const { salesClp, orders, averageTicketClp, topProduct } = report.summary
  if (orders === 0) return `Resumen de ventas de ${storeName}, ${period}: sin ventas.`
  const parts = [`${formatCLP(salesClp)} en ${ordersLabel(orders)}`]
  if (averageTicketClp !== null) parts.push(`ticket promedio ${formatCLP(averageTicketClp)}`)
  if (topProduct) parts.push(`más vendido: ${topProduct.name} (${unitsLabel(topProduct.units)})`)
  return `Resumen de ventas de ${storeName}, ${period}: ${parts.join(' · ')}.`
}

export const shareLink = (text: string): string => `https://wa.me/?text=${encodeURIComponent(text)}`
