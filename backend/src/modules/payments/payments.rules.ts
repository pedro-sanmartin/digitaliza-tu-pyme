import { randomBytes } from 'node:crypto'
import type { WebpayResult } from './webpay-gateway.js'

/** Reglas puras de los pagos de la suscripción (WebPay Plus, spec 4B-1; lo común también lo usa Mercado Pago, 4C-1). */

/** Meses que se pueden pagar de una vez (decisión 1). */
export const PAYABLE_MONTHS = [1, 3, 6, 12] as const
export type PayableMonths = (typeof PAYABLE_MONTHS)[number]

export const isPayableMonths = (months: number): months is PayableMonths =>
  (PAYABLE_MONTHS as readonly number[]).includes(months)

/** "1 mes", "3 meses". */
export const monthsText = (months: number): string => (months === 1 ? '1 mes' : `${months} meses`)

/** El monto se calcula siempre en el servidor con el precio del plan en la base. */
export const amountFor = (monthlyPriceClp: number, months: PayableMonths): number => monthlyPriceClp * months

/** Largo máximo de la orden de compra en WebPay Plus. */
export const BUY_ORDER_MAX = 26

/**
 * Orden de compra única: `DTP` + la fecha en base 36 + 10 caracteres al azar (22 en total, dentro de los
 * 26 que acepta Transbank). La unicidad también la asegura el índice único de `pagos.orden_compra`.
 */
export function newBuyOrder(now: Date, random: () => Buffer = () => randomBytes(8)): string {
  const stamp = now.getTime().toString(36).toUpperCase()
  const noise = BigInt(`0x${random().toString('hex')}`).toString(36).toUpperCase().padStart(10, '0').slice(-10)
  return `DTP${stamp}${noise}`.slice(0, BUY_ORDER_MAX)
}

export type PaymentStatus = 'pendiente' | 'aprobado' | 'rechazado' | 'anulado'

/** Lo que manda Transbank al volver (por GET o POST). */
export interface ReturnParams {
  token_ws?: string | undefined
  TBK_TOKEN?: string | undefined
  TBK_ORDEN_COMPRA?: string | undefined
  TBK_ID_SESION?: string | undefined
}

/** Qué hacer con un retorno de WebPay (decisión 3). */
export type ReturnAction =
  /** Flujo normal: confirmar con `commit`. */
  | { kind: 'commit'; token: string }
  /** La persona anuló en el formulario (`TBK_TOKEN`) o se acabó el tiempo (solo `TBK_ORDEN_COMPRA`). */
  | { kind: 'aborted'; token: string | null; buyOrder: string | null }
  /** Error en el formulario de pago: llegan `token_ws` y `TBK_TOKEN` juntos. */
  | { kind: 'form-error'; token: string }
  | { kind: 'invalid' }

const clean = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 && value.length <= 120 ? value : null

export function interpretReturn(params: ReturnParams): ReturnAction {
  const token = clean(params.token_ws)
  const tbkToken = clean(params.TBK_TOKEN)
  const buyOrder = clean(params.TBK_ORDEN_COMPRA)
  if (token && tbkToken) return { kind: 'form-error', token }
  if (token) return { kind: 'commit', token }
  if (tbkToken || buyOrder) return { kind: 'aborted', token: tbkToken, buyOrder }
  return { kind: 'invalid' }
}

export interface ExpectedPayment {
  amountClp: number
  buyOrder: string
}

/** Un pago está aprobado solo si Transbank lo autorizó con código 0 por el monto y la orden esperados. */
export const isApproved = (result: WebpayResult, payment: ExpectedPayment): boolean =>
  result.status === 'AUTHORIZED' &&
  result.responseCode === 0 &&
  result.amount === payment.amountClp &&
  result.buyOrder === payment.buyOrder

/** Resultado de `commit` en el retorno. */
export const commitOutcome = (result: WebpayResult, payment: ExpectedPayment): 'aprobado' | 'rechazado' =>
  isApproved(result, payment) ? 'aprobado' : 'rechazado'

/** Resultado de `status` en la conciliación (decisión 4): `INITIALIZED` = nunca se completó. */
export function statusOutcome(result: WebpayResult, payment: ExpectedPayment): 'aprobado' | 'rechazado' | 'anulado' {
  if (isApproved(result, payment)) return 'aprobado'
  if (result.status === 'INITIALIZED') return 'anulado'
  return 'rechazado'
}

/** Pendientes que la conciliación revisa: con más de 10 minutos (el formulario de WebPay ya expiró). */
export const RECONCILE_AFTER_MINUTES = 10

/** Detalle técnico guardado en `pagos.detalle` (máx. 500, sin datos personales). */
export function technicalDetail(result: WebpayResult | null, note?: string): string {
  const parts = [
    note,
    result && `estado ${result.status}`,
    result && result.responseCode !== null && `código ${result.responseCode}`,
  ].filter(Boolean)
  const text = parts.join(' · ')
  return text.length > 500 ? `${text.slice(0, 499)}…` : text
}
