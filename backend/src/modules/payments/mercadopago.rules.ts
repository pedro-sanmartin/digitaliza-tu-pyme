import { createHmac, timingSafeEqual } from 'node:crypto'
import type { PaymentStatus } from './payments.rules.js'

/** Reglas puras del pago de la suscripción con Mercado Pago Checkout Pro (spec 4C-1). */

/** Un pago de Mercado Pago, con solo lo que la app usa. */
export interface MpPayment {
  id: string
  /** `approved`, `rejected`, `cancelled`, `pending`, `in_process`, `refunded`… */
  status: string
  statusDetail: string | null
  externalReference: string | null
  amount: number | null
  cardLast4: string | null
}

export interface ExpectedMpPayment {
  amountClp: number
  buyOrder: string
}

/** Qué significa un pago de Mercado Pago para nuestro pago (alcance 5). */
export function mpOutcome(payment: MpPayment, expected: ExpectedMpPayment): PaymentStatus {
  if (payment.externalReference !== expected.buyOrder) return 'rechazado'
  switch (payment.status) {
    case 'approved':
      return payment.amount === expected.amountClp ? 'aprobado' : 'rechazado'
    case 'rejected':
      return 'rechazado'
    case 'cancelled':
    case 'refunded':
    case 'charged_back':
      return 'anulado'
    default:
      return 'pendiente'
  }
}

/**
 * Si un resultado cambia el pago: uno aprobado ya no cambia (idempotencia); uno rechazado o anulado sí puede
 * pasar a aprobado, porque en Checkout Pro se puede reintentar con otra tarjeta; `pendiente` no cierra nada.
 */
export function canApply(current: string, next: PaymentStatus): next is Exclude<PaymentStatus, 'pendiente'> {
  if (next === 'pendiente' || current === 'aprobado') return false
  return current === 'pendiente' || next === 'aprobado'
}

/**
 * Conciliación (alcance 7) con los pagos encontrados por `external_reference`: uno aprobado gana; si no,
 * uno en curso deja esperar; si solo hay rechazados o anulados, el último decide; sin pagos, `anulado`.
 */
export function reconcileOutcome(
  payments: MpPayment[],
  expected: ExpectedMpPayment,
): { outcome: PaymentStatus; payment: MpPayment | null } {
  const judged = payments.map((payment) => ({ payment, outcome: mpOutcome(payment, expected) }))
  const approved = judged.find((item) => item.outcome === 'aprobado')
  if (approved) return approved
  if (judged.some((item) => item.outcome === 'pendiente')) return { outcome: 'pendiente', payment: null }
  const last = judged.at(-1)
  return last ?? { outcome: 'anulado', payment: null }
}

/** Detalle técnico guardado en `pagos.detalle` (máx. 500, sin datos personales). */
export function mpDetail(payment: MpPayment | null, note?: string): string | null {
  const parts = [note, payment && `estado ${payment.status}`, payment?.statusDetail && `detalle ${payment.statusDetail}`].filter(Boolean)
  const text = parts.join(' · ')
  if (!text) return null
  return text.length > 500 ? `${text.slice(0, 499)}…` : text
}

/** `x-signature: ts=1704908010,v1=618c8534…` → sus partes. */
export function parseSignature(header: string | undefined): { ts: string; v1: string } | null {
  if (!header || header.length > 300) return null
  const parts = Object.fromEntries(
    header.split(',').map((part) => {
      const [key, ...value] = part.trim().split('=')
      return [key?.trim() ?? '', value.join('=').trim()]
    }),
  )
  const ts = parts.ts
  const v1 = parts.v1
  if (!ts || !/^\d{1,20}$/.test(ts) || !v1 || !/^[0-9a-f]{64}$/i.test(v1)) return null
  return { ts, v1: v1.toLowerCase() }
}

/** Plantilla que firma Mercado Pago: `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` (se omite lo que falta). */
export function signatureManifest(input: { dataId?: string | null; requestId?: string | null; ts: string }): string {
  // Mercado Pago pide el `data.id` en minúsculas cuando es alfanumérico.
  const dataId = input.dataId ? input.dataId.toLowerCase() : null
  return `${dataId ? `id:${dataId};` : ''}${input.requestId ? `request-id:${input.requestId};` : ''}ts:${input.ts};`
}

export const signManifest = (secret: string, manifest: string): string =>
  createHmac('sha256', secret).update(manifest).digest('hex')

/** Verifica la firma del webhook en tiempo constante (alcance 4). Sin secreto, nada es válido. */
export function isValidSignature(input: {
  header: string | undefined
  requestId: string | undefined
  dataId: string | null
  secret: string | null | undefined
}): boolean {
  if (!input.secret) return false
  const signature = parseSignature(input.header)
  if (!signature) return false
  const expected = signManifest(input.secret, signatureManifest({ dataId: input.dataId, requestId: input.requestId ?? null, ts: signature.ts }))
  return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature.v1, 'hex'))
}

/** Valor útil de un parámetro del retorno (`null` y `"null"` cuentan como ausentes). */
export function returnParam(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 && value.length <= 120 && value !== 'null' ? value : null
}
