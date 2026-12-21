import type { Logger } from 'pino'
import type { PrismaClient } from '../../generated/prisma/client.js'
import type { Actor } from '../../shared/auth/actor.js'
import type { Clock } from '../../shared/clock.js'
import { HttpError } from '../../shared/http/problem.js'
import type { PlansService } from '../plans/plans.service.js'
import type { MercadoPagoGateway } from './mercadopago-gateway.js'
import { canApply, isValidSignature, mpDetail, mpOutcome, reconcileOutcome, returnParam, type MpPayment } from './mercadopago.rules.js'
import { MERCADOPAGO, PaymentsRepository } from './payments.repository.js'
import { monthsText, newBuyOrder, RECONCILE_AFTER_MINUTES, type PaymentStatus } from './payments.rules.js'
import {
  closePayment,
  errorMessage as message,
  quoteSubscription,
  savePendingPayment,
  TRANSACTION_TIMEOUT_MS,
  type CloseSource,
  type ReconcileResult,
  type ReturnResult,
} from './payments.shared.js'

/**
 * Pago de la suscripción con Mercado Pago Checkout Pro (spec 4C-1). El monto sale del plan en la base y el
 * resultado sale siempre de la API de Mercado Pago (nunca de la URL ni del cuerpo del webhook). Retorno,
 * webhook y conciliación aplican el pago con la misma regla, con el pago bloqueado (`FOR UPDATE`).
 */

export const MP_GATEWAY_DOWN = 'No pudimos conectar con Mercado Pago. Intenta de nuevo en unos minutos.'

export interface MercadoPagoServiceDeps {
  db: PrismaClient
  clock: Clock
  logger: Logger
  gateway: MercadoPagoGateway
  plans: PlansService
  /** `API_PUBLIC_URL/api/v1/payments/mercadopago/return`. */
  returnUrl: string
  /** Webhook; `null` cuando la API no tiene URL pública `https` (en local). */
  notificationUrl: string | null
  /** `MERCADOPAGO_WEBHOOK_SECRET`; sin él el webhook no procesa nada. */
  webhookSecret: string | null
}

/** Parámetros con que vuelve Checkout Pro. */
export interface MpReturnParams {
  payment_id?: string | undefined
  collection_id?: string | undefined
  external_reference?: string | undefined
  preference_id?: string | undefined
}

export interface MpWebhook {
  signature: string | undefined
  requestId: string | undefined
  /** `data.id` de la URL (o del cuerpo, si no viene en la URL). */
  dataId: string | null
  type: string | null
}

export type WebhookResult = 'procesado' | 'ignorado' | 'firma-invalida'

export class MercadoPagoService {
  constructor(private readonly deps: MercadoPagoServiceDeps) {}

  /** `POST /payments/mercadopago`: crea la preferencia y guarda el pago pendiente. */
  async start(actor: Actor, months: number): Promise<{ url: string }> {
    const { db, clock, gateway, logger } = this.deps
    const quote = await quoteSubscription(db, actor, months)
    const now = clock()
    const buyOrder = newBuyOrder(now)
    let preference
    try {
      preference = await gateway.createPreference({
        externalReference: buyOrder,
        amount: quote.amountClp,
        title: `Plan Emprendedor · ${monthsText(months)}`,
        returnUrl: this.deps.returnUrl,
        notificationUrl: this.deps.notificationUrl,
      })
    } catch (error) {
      logger.warn({ err: message(error), gateway: gateway.name }, 'Mercado Pago no respondió al crear la preferencia')
      throw new HttpError(502, MP_GATEWAY_DOWN)
    }
    const payment = await db.$transaction((tx) =>
      savePendingPayment(tx, { gateway: MERCADOPAGO, quote, months, actor, token: preference.id, buyOrder, createdAt: now }),
    )
    logger.info({ paymentId: payment.id, amountClp: quote.amountClp, months, gateway: gateway.name }, 'pago Mercado Pago creado')
    return { url: preference.url }
  }

  /** Retorno de Checkout Pro (alcance 3): consulta el pago y dice a dónde redirigir. Nunca lanza. */
  async handleReturn(params: MpReturnParams, correlationId?: string): Promise<ReturnResult> {
    const paymentId = returnParam(params.payment_id) ?? returnParam(params.collection_id)
    try {
      if (paymentId) {
        const payment = await this.deps.gateway.getPayment(paymentId)
        return await this.apply(payment, 'retorno', correlationId)
      }
      const buyOrder = returnParam(params.external_reference)
      const preferenceId = returnParam(params.preference_id)
      if (!buyOrder || !preferenceId) return 'error'
      return await this.abandon(buyOrder, preferenceId, correlationId)
    } catch (error) {
      this.deps.logger.error({ err: message(error) }, 'falló el retorno de Mercado Pago')
      // Si Mercado Pago no respondió, el pago sigue pendiente y lo cierra la conciliación.
      return paymentId ? 'pendiente' : 'error'
    }
  }

  /** Webhook (alcance 4): firma verificada; el estado se consulta en Mercado Pago. */
  async handleWebhook(notification: MpWebhook, correlationId?: string): Promise<WebhookResult> {
    const valid = isValidSignature({
      header: notification.signature,
      requestId: notification.requestId,
      dataId: notification.dataId,
      secret: this.deps.webhookSecret,
    })
    if (!valid) return 'firma-invalida'
    if (notification.type !== 'payment' || !notification.dataId) return 'ignorado'
    const payment = await this.deps.gateway.getPayment(notification.dataId)
    const result = await this.apply(payment, 'webhook', correlationId)
    return result === 'error' ? 'ignorado' : 'procesado'
  }

  /** Aplica un pago de Mercado Pago a nuestro pago (alcance 5). */
  private apply(mp: MpPayment, source: CloseSource, correlationId?: string): Promise<ReturnResult> {
    const buyOrder = mp.externalReference
    if (!buyOrder) return Promise.resolve('error')
    return this.deps.db.$transaction(
      async (tx) => {
        const payment = await new PaymentsRepository(tx).lockByBuyOrder(buyOrder, MERCADOPAGO)
        if (!payment) return 'error'
        const outcome = mpOutcome(mp, { amountClp: payment.amountClp, buyOrder })
        if (!canApply(payment.status, outcome)) return payment.status === 'pendiente' ? outcome : (payment.status as PaymentStatus)
        await closePayment(
          tx,
          this.deps,
          payment,
          outcome,
          { cardLast4: mp.cardLast4, gatewayPaymentId: mp.id, detail: mpDetail(mp), audit: { gatewayPaymentId: mp.id } },
          source,
          correlationId,
        )
        return outcome
      },
      { timeout: TRANSACTION_TIMEOUT_MS },
    )
  }

  /** Volvió sin pagar: el pago pendiente queda anulado (puede aprobarse después si llega un pago). */
  private abandon(buyOrder: string, preferenceId: string, correlationId?: string): Promise<ReturnResult> {
    return this.deps.db.$transaction(async (tx) => {
      const payment = await new PaymentsRepository(tx).lockByBuyOrder(buyOrder, MERCADOPAGO)
      // La preferencia también debe coincidir: la URL sola no basta para tocar un pago.
      if (!payment || payment.externalReference !== preferenceId) return 'error'
      if (payment.status !== 'pendiente') return payment.status as PaymentStatus
      await closePayment(tx, this.deps, payment, 'anulado', { detail: 'volvió sin pagar desde Mercado Pago' }, 'retorno', correlationId)
      return 'anulado'
    })
  }

  /**
   * Conciliación (alcance 7): busca en Mercado Pago los pendientes con más de 10 minutos por su
   * `external_reference` y los cierra. Si Mercado Pago falla con uno, sigue con los demás. Idempotente.
   */
  async reconcile(): Promise<ReconcileResult> {
    const { db, clock, gateway } = this.deps
    const before = new Date(clock().getTime() - RECONCILE_AFTER_MINUTES * 60_000)
    const pending = await new PaymentsRepository(db).pendingBefore(before, MERCADOPAGO)
    const summary: ReconcileResult = { closed: 0, approved: 0, failures: [] }
    for (const { id, buyOrder } of pending) {
      try {
        if (!buyOrder) throw new Error('pago sin orden de compra')
        const found = await gateway.searchByReference(buyOrder)
        const outcome = await db.$transaction(
          async (tx) => {
            const payment = await new PaymentsRepository(tx).lockById(id)
            if (!payment || payment.status !== 'pendiente') return null
            const decision = reconcileOutcome(found, { amountClp: payment.amountClp, buyOrder })
            if (decision.outcome === 'pendiente') return null
            const mp = decision.payment
            await closePayment(
              tx,
              this.deps,
              payment,
              decision.outcome,
              {
                cardLast4: mp?.cardLast4 ?? null,
                ...(mp && { gatewayPaymentId: mp.id }),
                detail: mpDetail(mp, mp ? 'conciliación' : 'conciliación: sin pagos en Mercado Pago'),
              },
              'conciliacion',
            )
            return decision.outcome
          },
          { timeout: TRANSACTION_TIMEOUT_MS },
        )
        if (outcome) {
          summary.closed += 1
          if (outcome === 'aprobado') summary.approved += 1
        }
      } catch (error) {
        summary.failures.push({ paymentId: id, message: message(error) })
      }
    }
    return summary
  }
}
