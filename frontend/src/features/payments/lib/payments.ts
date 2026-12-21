import { fullDate } from '@/shared/lib/calendar'
import { formatCLP } from '@/shared/lib/format'
import type { Payment, PaymentGateway, PaymentStatus } from '../api/payments.api'

/** Textos y reglas de los pagos con WebPay (spec 4B-1) y Mercado Pago (4C-1). Funciones puras, con pruebas unitarias. */

/** Meses que se pueden pagar de una vez (decisión 1). El servidor también lo valida. */
export const PAYABLE_MONTHS = [1, 3, 6, 12] as const

export const monthsLabel = (months: number): string => (months === 1 ? '1 mes' : `${months} meses`)

/** "$29.970 por 3 meses". Solo para mostrar: el monto lo calcula el servidor. */
export const totalText = (monthlyPriceClp: number, months: number): string =>
  `${formatCLP(monthlyPriceClp * months)} por ${monthsLabel(months)}`

/** Resultado con que vuelve WebPay a `/cuenta?pago=…` (decisión 3). */
export const RETURN_RESULTS = ['aprobado', 'rechazado', 'anulado', 'pendiente', 'error'] as const
export type ReturnResult = (typeof RETURN_RESULTS)[number]

export const parseReturnResult = (value: unknown): ReturnResult | null =>
  typeof value === 'string' && (RETURN_RESULTS as readonly string[]).includes(value) ? (value as ReturnResult) : null

/** El mensaje al volver de WebPay; el aprobado incluye el último día del plan cuando ya se conoce. */
export function returnMessage(result: ReturnResult, lastDay: string | null = null): string {
  switch (result) {
    case 'aprobado':
      return lastDay ? `¡Listo! Tu Plan Emprendedor quedó activo hasta el ${fullDate(lastDay)}.` : '¡Listo! Tu Plan Emprendedor quedó activo.'
    case 'rechazado':
      return 'Tu pago fue rechazado. No se hizo ningún cobro; puedes intentarlo de nuevo.'
    case 'anulado':
      return 'Anulaste el pago. No se hizo ningún cobro.'
    case 'pendiente':
      return 'Estamos confirmando tu pago con WebPay. Revisa en unos minutos.'
    default:
      return 'No pudimos confirmar tu pago. Si se hizo el cobro, lo revisaremos y activaremos tu plan.'
  }
}

export const STATUS_LABELS: Record<PaymentStatus, string> = {
  pendiente: 'Pendiente',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
  anulado: 'Anulado',
}

export const STATUS_TONES = {
  pendiente: 'info',
  aprobado: 'success',
  rechazado: 'warning',
  anulado: 'neutral',
} as const satisfies Record<PaymentStatus, 'info' | 'success' | 'warning' | 'neutral'>

const dateFormatter = new Intl.DateTimeFormat('es-CL', {
  timeZone: 'America/Santiago',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export const GATEWAY_LABELS: Record<PaymentGateway, string> = { webpay: 'WebPay', mercadopago: 'Mercado Pago' }

/** El 502 al iniciar un pago: la pasarela no respondió (el cliente HTTP no muestra el detalle de los 5xx). */
export const gatewayDown = (gateway: PaymentGateway): string =>
  `No pudimos conectar con ${GATEWAY_LABELS[gateway]}. Intenta de nuevo en unos minutos.`

/** "21 dic 2026, 12:30" en la hora de Chile (armado por partes: los separadores cambian según ICU). */
export function paymentDateTime(iso: string): string {
  const parts = dateFormatter.formatToParts(new Date(iso))
  const part = (type: Intl.DateTimeFormatPartTypes): string => parts.find((entry) => entry.type === type)?.value ?? ''
  return `${part('day')} ${part('month').replace('.', '')} ${part('year')}, ${part('hour')}:${part('minute')}`
}

/**
 * Envía el navegador al formulario de WebPay: un POST con `token_ws`, como pide Transbank. El formulario
 * se arma con el DOM (sin HTML en texto) y se quita después de enviarlo.
 */
export function submitToWebpay(url: string, token: string, doc: Document = document): void {
  const form = doc.createElement('form')
  form.method = 'POST'
  form.action = url
  form.hidden = true
  const input = doc.createElement('input')
  input.type = 'hidden'
  input.name = 'token_ws'
  input.value = token
  form.append(input)
  doc.body.append(form)
  form.submit()
  form.remove()
}

/** "21 dic 2026, 12:30 · WebPay · Tarjeta terminada en 6623" (spec 4C-1: con el medio de pago). */
export function paymentDetail(payment: Pick<Payment, 'createdAt' | 'gateway' | 'cardLast4'>): string {
  const parts = [paymentDateTime(payment.createdAt), GATEWAY_LABELS[payment.gateway]]
  if (payment.cardLast4) parts.push(`Tarjeta terminada en ${payment.cardLast4}`)
  return parts.join(' · ')
}

/** Lleva el navegador al checkout de Mercado Pago (una navegación normal, sin formulario). */
export function goToCheckout(url: string, win: Pick<Window, 'location'> = window): void {
  win.location.assign(url)
}
