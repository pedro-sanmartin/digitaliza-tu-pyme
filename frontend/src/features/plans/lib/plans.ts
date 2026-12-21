import { dayParts, fullDate, MONTHS } from '@/shared/lib/calendar'
import { formatCLP, formatNumber } from '@/shared/lib/format'
import type { MySubscription, Plan, PlanNotice } from '../api/plans.api'

/** Textos de planes y suscripciones (spec 4A-1). Funciones puras, con pruebas unitarias. */

export const FREE_PLAN = 'gratuito'
export const ADVANCED_PLAN = 'emprendedor'

/** "Gratis" o "$9.990 al mes". */
export const priceLabel = (plan: Plan): string =>
  plan.monthlyPriceClp === 0 ? 'Gratis' : `${formatCLP(plan.monthlyPriceClp)} al mes`

/** Lo que incluye un plan, desde sus límites (decisión 5: sin precios ni beneficios repetidos en el frontend). */
export function planFeatures(plan: Plan): string[] {
  const products =
    plan.productLimit === null ? 'Productos sin límite' : `Hasta ${formatNumber(plan.productLimit)} productos en tu catálogo`
  if (!plan.advancedReports) return [products, 'Reportes de tus ventas de los últimos 7 días', 'Tu vitrina web y pedidos por WhatsApp']
  return [
    products,
    'Reportes de 30 días, del mes o de las fechas que elijas (hasta 1 año)',
    'Comparación con el período anterior',
    'Ventas por canal: tienda física, vitrina web y WhatsApp',
    'Descarga de tus ventas en Excel',
  ]
}

export const advancedPlanOf = (plans: Plan[] | undefined): Plan | undefined =>
  plans?.find((plan) => plan.code === ADVANCED_PLAN)

/** "20 de enero" */
export function dayAndMonth(date: string): string {
  const { day, month } = dayParts(date)
  return `${day} de ${MONTHS[month - 1] ?? ''}`
}

const remaining = (days: number): string =>
  days === 0 ? 'vence hoy' : days === 1 ? 'queda 1 día' : `quedan ${formatNumber(days)} días`

/** "Vigente hasta el 20 de enero de 2027 · quedan 31 días" o "Sin fecha de término". */
export function validityText(subscription: MySubscription['subscription']): string {
  if (subscription.lastDay === null || subscription.daysLeft === null) return 'Sin fecha de término'
  return `Vigente hasta el ${fullDate(subscription.lastDay)} · ${remaining(subscription.daysLeft)}`
}

/** El aviso de la campana y de "Mi plan" (decisión 4). */
export function noticeText(notice: PlanNotice, current: Plan): string {
  if (notice.kind === 'expiring') {
    const when =
      notice.daysLeft === 0
        ? 'vence hoy'
        : notice.daysLeft === 1
          ? `vence mañana (${dayAndMonth(notice.lastDay)})`
          : `vence en ${formatNumber(notice.daysLeft)} días (${dayAndMonth(notice.lastDay)})`
    return `Tu ${current.name} ${when}`
  }
  return `Tu ${notice.planName} venció el ${dayAndMonth(notice.lastDay)}: volviste al ${current.name}`
}
