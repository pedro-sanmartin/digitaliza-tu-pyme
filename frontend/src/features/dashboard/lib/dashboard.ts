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

/** Días en palabras: pasaron a `shared/lib/calendar` (spec 3C-2) y se reexportan para 2C-1. */
export { longDay, shortDay } from '@/shared/lib/calendar'

/** Alto de cada barra: pasó a `shared/lib/charts` (spec 3C-2); se reexporta para las pruebas de 2C-1. */
export { barHeights } from '@/shared/lib/charts'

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
