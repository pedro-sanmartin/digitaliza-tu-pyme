import type { Logger } from 'pino'
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js'
import type { Actor } from '../../shared/auth/actor.js'
import type { Clock } from '../../shared/clock.js'
import { HttpError } from '../../shared/http/problem.js'
import type { PlansService } from '../plans/plans.service.js'
import { PaymentsRepository, WEBPAY, type PaymentRow } from './payments.repository.js'
import {
  commitOutcome,
  interpretReturn,
  newBuyOrder,
  RECONCILE_AFTER_MINUTES,
  statusOutcome,
  technicalDetail,
  type PaymentStatus,
  type ReturnParams,
} from './payments.rules.js'
import type { PaymentDto, WebpayStartDto } from './payments.schemas.js'
import {
  closePayment,
  errorMessage as message,
  NO_STORE,
  quoteSubscription,
  savePendingPayment,
  TRANSACTION_TIMEOUT_MS,
  type CloseSource,
  type ReconcileResult,
  type ReturnResult,
} from './payments.shared.js'
import type { WebpayGateway, WebpayResult } from './webpay-gateway.js'

/**
 * Pago de la suscripción con WebPay Plus (spec 4B-1). El monto sale siempre del plan en la base; el
 * resultado sale siempre de Transbank (`commit` en el retorno, `status` en la conciliación). Aprobar un
 * pago y extender el plan ocurren en la misma transacción, con el pago bloqueado (`FOR UPDATE`).
 */

export { INVALID_MONTHS, NO_STORE, type ReconcileResult, type ReturnResult } from './payments.shared.js'
export const GATEWAY_DOWN = 'No pudimos conectar con WebPay. Intenta de nuevo en unos minutos.'
export const APPROVED_REASON = 'Pago WebPay aprobado'
const RECENT_PAYMENTS = 20

export interface PaymentsServiceDeps {
  db: PrismaClient
  clock: Clock
  logger: Logger
  gateway: WebpayGateway
  plans: PlansService
  /** `API_PUBLIC_URL/api/v1/payments/webpay/return`. */
  returnUrl: string
}

export class PaymentsService {
  constructor(private readonly deps: PaymentsServiceDeps) {}

  /** `POST /payments/webpay`: crea la transacción en Transbank y guarda el pago pendiente. */
  async startWebpay(actor: Actor, months: number): Promise<WebpayStartDto> {
    const { db, clock, gateway, logger } = this.deps
    const quote = await quoteSubscription(db, actor, months)
    const now = clock()
    const buyOrder = newBuyOrder(now)
    let created
    try {
      created = await gateway.create({ buyOrder, sessionId: quote.storeId, amount: quote.amountClp, returnUrl: this.deps.returnUrl })
    } catch (error) {
      logger.warn({ err: message(error), gateway: gateway.name }, 'WebPay no respondió al crear la transacción')
      throw new HttpError(502, GATEWAY_DOWN)
    }

    const payment = await db.$transaction((tx) =>
      savePendingPayment(tx, { gateway: WEBPAY, quote, months, actor, token: created.token, buyOrder, createdAt: now }),
    )
    logger.info({ paymentId: payment.id, amountClp: quote.amountClp, months }, 'pago WebPay creado')
    return { url: created.url, token: created.token }
  }

  async list(actor: Actor): Promise<PaymentDto[]> {
    const repo = new PaymentsRepository(this.deps.db)
    const store = await repo.storeOfUser(actor.userId)
    if (!store) throw new HttpError(409, NO_STORE)
    const rows = await repo.recentOfStore(store.id, RECENT_PAYMENTS)
    return rows.map((row) => ({
      id: row.id,
      gateway: row.gateway as PaymentDto['gateway'],
      createdAt: row.createdAt.toISOString(),
      months: row.months ?? 1,
      amountClp: row.amountClp,
      status: row.status as PaymentDto['status'],
      cardLast4: row.cardLast4,
      paidAt: row.paidAt?.toISOString() ?? null,
    }))
  }

  /** Retorno de WebPay (decisión 3): confirma, cierra el pago y dice a dónde redirigir. Nunca lanza. */
  async handleReturn(params: ReturnParams, correlationId?: string): Promise<ReturnResult> {
    const action = interpretReturn(params)
    try {
      switch (action.kind) {
        case 'commit':
          return await this.commitReturn(action.token, correlationId)
        case 'form-error':
          return await this.closeWithoutCommit({ token: action.token, buyOrder: null }, 'rechazado', 'error en el formulario de WebPay', correlationId)
        case 'aborted':
          return await this.closeWithoutCommit(action, 'anulado', 'anulado o tiempo agotado en WebPay', correlationId)
        default:
          return 'error'
      }
    } catch (error) {
      this.deps.logger.error({ err: message(error), kind: action.kind }, 'falló el retorno de WebPay')
      return 'error'
    }
  }

  private commitReturn(token: string, correlationId?: string): Promise<ReturnResult> {
    return this.deps.db.$transaction(
      async (tx) => {
        const repo = new PaymentsRepository(tx)
        const payment = await repo.lockByToken(token)
        if (!payment) return 'error'
        // Idempotencia: un pago ya cerrado no se vuelve a confirmar.
        if (payment.status !== 'pendiente') return payment.status as PaymentStatus
        let result: WebpayResult
        try {
          result = await this.deps.gateway.commit(token)
        } catch (error) {
          // Queda pendiente: la conciliación lo cierra con `status`.
          this.deps.logger.warn({ paymentId: payment.id, err: message(error) }, 'WebPay no confirmó el pago; queda pendiente')
          return 'pendiente'
        }
        const outcome = commitOutcome(result, { amountClp: payment.amountClp, buyOrder: payment.buyOrder ?? '' })
        await this.close(tx, payment, outcome, result, 'retorno', correlationId)
        return outcome
      },
      { timeout: TRANSACTION_TIMEOUT_MS },
    )
  }

  private closeWithoutCommit(
    ref: { token: string | null; buyOrder: string | null },
    outcome: 'rechazado' | 'anulado',
    note: string,
    correlationId?: string,
  ): Promise<ReturnResult> {
    return this.deps.db.$transaction(async (tx) => {
      const repo = new PaymentsRepository(tx)
      const payment =
        (ref.token ? await repo.lockByToken(ref.token) : null) ?? (ref.buyOrder ? await repo.lockByBuyOrder(ref.buyOrder) : null)
      if (!payment) return 'error'
      if (payment.status !== 'pendiente') return payment.status as PaymentStatus
      await this.close(tx, payment, outcome, null, 'retorno', correlationId, note)
      return outcome
    })
  }

  /** Cierra un pago pendiente de WebPay (y activa el plan si se aprobó). */
  private close(
    tx: Prisma.TransactionClient,
    payment: PaymentRow,
    outcome: Exclude<PaymentStatus, 'pendiente'>,
    result: WebpayResult | null,
    source: CloseSource,
    correlationId?: string,
    note?: string,
  ): Promise<void> {
    return closePayment(
      tx,
      this.deps,
      payment,
      outcome,
      {
        authorizationCode: result?.authorizationCode ?? null,
        cardLast4: result?.cardLast4 ?? null,
        responseCode: result?.responseCode ?? null,
        detail: technicalDetail(result, note ?? (source === 'conciliacion' ? 'conciliación' : undefined)) || null,
      },
      source,
      correlationId,
    )
  }

  /**
   * Conciliación (decisión 4): consulta en Transbank los pendientes con más de 10 minutos y los cierra.
   * Si Transbank falla con un pago, sigue con los demás. Idempotente.
   */
  async reconcile(): Promise<ReconcileResult> {
    const { db, clock, gateway } = this.deps
    const before = new Date(clock().getTime() - RECONCILE_AFTER_MINUTES * 60_000)
    const pending = await new PaymentsRepository(db).pendingBefore(before)
    const summary: ReconcileResult = { closed: 0, approved: 0, failures: [] }
    for (const { id, externalReference } of pending) {
      try {
        const result = await gateway.status(externalReference)
        const outcome = await db.$transaction(
          async (tx) => {
            const payment = await new PaymentsRepository(tx).lockById(id)
            if (!payment || payment.status !== 'pendiente') return null
            const closed = statusOutcome(result, { amountClp: payment.amountClp, buyOrder: payment.buyOrder ?? '' })
            await this.close(tx, payment, closed, result, 'conciliacion')
            return closed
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
