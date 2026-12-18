import type { RouteLocationRaw } from 'vue-router'
import { formatNumber } from '@/shared/lib/format'
import type { KpiTrend } from '@/shared/ui'
import type { Dashboard, DashboardDay, DashboardOrder } from '../api/dashboard.api'

/** Textos y cálculos del dashboard (spec 2C-1). Funciones puras, con pruebas unitarias. */

const plural = (count: number, one: string, many: string): string =>
  `${formatNumber(count)} ${count === 1 ? one : many}`

/** "Juan Pérez Soto" → "Juan P.": el dashboard no muestra el nombre completo del cliente. */
export function shortName(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean)
  const [first, second] = words
  if (!first) return 'Cliente'
  return second ? `${first} ${second.charAt(0).toLocaleUpperCase('es-CL')}.` : first
}

/** "Juan P. · 2 Marraqueta y 2 productos más". */
export function orderSummary(order: Pick<DashboardOrder, 'customerName' | 'itemCount' | 'firstItem'>): string {
  const customer = shortName(order.customerName)
  if (!order.firstItem) return customer
  const others = order.itemCount - 1
  const rest = others > 0 ? ` y ${plural(others, 'producto más', 'productos más')}` : ''
  return `${customer} · ${formatNumber(order.firstItem.quantity)} ${order.firstItem.name}${rest}`
}

export interface SalesTrend {
  trend?: KpiTrend
  hint: string
}

/** Flecha y texto de "Ventas hoy" contra ayer a la misma hora (decisión 2). */
export function salesTrend(sales: Dashboard['sales']): SalesTrend {
  const { changePercent } = sales
  if (changePercent === null) return { hint: 'Sin ventas ayer a esta hora' }
  if (changePercent === 0) return { hint: 'Igual que ayer a esta hora' }
  return {
    trend: { direction: changePercent > 0 ? 'up' : 'down', percent: Math.abs(changePercent) },
    hint: 'vs. ayer a esta hora',
  }
}

/** "de 100 disponibles" bajo la cantidad de productos; sin límite, solo "productos". */
export function productsHint(products: Dashboard['products']): string {
  if (products.limit === null) return products.used === 1 ? 'producto' : 'productos'
  return `de ${formatNumber(products.limit)} disponibles`
}

export const atProductLimit = (products: Dashboard['products']): boolean =>
  products.limit !== null && products.used >= products.limit

/** Texto bajo "Alertas de stock", igual que la campana. */
export function alertsHint(alerts: Dashboard['stockAlerts']): string {
  if (alerts.total === 0) return 'Todo con stock'
  const parts: string[] = []
  if (alerts.outOfStock > 0) parts.push(plural(alerts.outOfStock, 'agotado', 'agotados'))
  if (alerts.lowStock > 0) parts.push(`${formatNumber(alerts.lowStock)} con stock bajo`)
  return parts.join(' · ')
}

/** Al inventario con el filtro de stock bajo, o de agotados si solo hay agotados. */
export function alertsLink(alerts: Dashboard['stockAlerts']): RouteLocationRaw {
  if (alerts.total === 0) return { name: 'inventario' }
  return { name: 'inventario', query: { estado: alerts.lowStock > 0 ? 'stock_bajo' : 'agotado' } }
}

const SHORT_DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const
const LONG_DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const
const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
] as const

/** `AAAA-MM-DD` es un día de calendario de Chile: se lee en UTC para no correrlo de día. */
function parts(date: string): { weekday: number; day: number; month: number } {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number)
  return { weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay(), day, month }
}

/** "Lun" bajo cada barra. */
export const shortDay = (date: string): string => SHORT_DAYS[parts(date).weekday] ?? ''

/** "lunes 14 de diciembre" para la tabla accesible. */
export function longDay(date: string): string {
  const { weekday, day, month } = parts(date)
  return `${LONG_DAYS[weekday] ?? ''} ${day} de ${MONTHS[month - 1] ?? ''}`
}

/** Alto de cada barra en % del día con más ventas; un día con ventas se ve aunque sea pequeño. */
export function barHeights(week: Pick<DashboardDay, 'totalClp'>[]): number[] {
  const max = Math.max(0, ...week.map((day) => day.totalClp))
  if (max === 0) return week.map(() => 0)
  return week.map((day) => (day.totalClp > 0 ? Math.max(4, Math.round((day.totalClp / max) * 100)) : 0))
}

export const weekTotal = (week: Pick<DashboardDay, 'totalClp'>[]): number =>
  week.reduce((sum, day) => sum + day.totalClp, 0)

export const ordersLabel = (count: number): string => plural(count, 'pedido', 'pedidos')

const orderDateFormatter = new Intl.DateTimeFormat('es-CL', {
  timeZone: 'America/Santiago',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** "18/12, 14:30" en la hora de Chile, armado por partes: el separador de es-CL cambia según la versión de ICU. */
export function formatOrderDate(iso: string): string {
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    orderDateFormatter.formatToParts(new Date(iso)).find((entry) => entry.type === type)?.value ?? ''
  return `${part('day')}/${part('month')}, ${part('hour')}:${part('minute')}`
}
