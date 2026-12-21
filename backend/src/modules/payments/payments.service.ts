import type { Logger } from 'pino'
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js'
import { recordAudit } from '../../shared/audit/audit.js'
import type { Actor } from '../../shared/auth/actor.js'
import type { Clock } from '../../shared/clock.js'
import { HttpError } from '../../shared/http/problem.js'
import { ADVANCED_PLAN } from '../plans/plans.rules.js'
import type { PlansService } from '../plans/plans.service.js'
import { PaymentsRepository, type PaymentRow } from './payments.repository.js'
import {
  amountFor,
  commitOutcome,
  interpretReturn,
  isPayableMonths,
  newBuyOrder,
  RECONCILE_AFTER_MINUTES,
  statusOutcome,
  technicalDetail,
  type PaymentStatus,
  type ReturnParams,
} from './payments.rules.js'
import type { PaymentDto, WebpayStartDto } from './payments.schemas.js'
import type { WebpayGateway, WebpayResult } from './webpay-gateway.js'

/**
 * Pago de la suscripción con WebPay Plus (spec 4B-1). El monto sale siempre del plan en la base; el
 * resultado sale siempre de Transbank (`commit` en el retorno, `status` en la conciliación). Aprobar un
 * pago y extender el plan ocurren en la misma transacción, con el pago bloqueado (`FOR UPDATE`).
 */

export const NO_STORE = 'Crea tu tienda antes de contratar un plan.'
export const INVALID_MONTHS = 'Elige 1, 3, 6 o 12 meses.'
export const GATEWAY_DOWN = 'No pudimos conectar con WebPay. Intenta de nuevo en unos minutos.'
export const APPROVED_REASON = 'Pago WebPay aprobado'
const RECENT_PAYMENTS = 20
/** `commit` llama a Transbank dentro de la transacción: margen sobre los 5 s por defecto de Prisma. */
const TRANSACTION_TIMEOUT_MS = 30_000

/** Lo que ve la persona al volver de WebPay (`/cuenta?pago=…`). */
export type ReturnResult = PaymentStatus | 'error'

export interface ReconcileResult {
  /** Pagos cerrados en esta pasada (aprobados, rechazados o anulados). */
  closed: number
  approved: number
  failures: { paymentId: string; message: string }[]
}

export interface PaymentsServiceDeps {
  db: PrismaClient
  clock: Clock
  logger: Logger
  gateway: WebpayGateway
  plans: PlansService
  /** `API_PUBLIC_URL/api/v1/payments/webpay/return`. */
  returnUrl: string
}

type Source = 'retorno' | 'conciliacion'

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))

export class PaymentsService {
  constructor(private readonly deps: PaymentsServiceDeps) {}

  /** `POST /payments/webpay`: crea la transacción en Transbank y guarda el pago pendiente. */
  async startWebpay(actor: Actor, months: number): Promise<WebpayStartDto> {
    if (!isPayableMonths(months)) throw new HttpError(422, INVALID_MONTHS)
    const { db, clock, gateway, logger } = this.deps
    const repo = new PaymentsRepository(db)
    const store = await repo.storeOfUser(actor.userId)
    if (!store) throw new HttpError(409, NO_STORE)
    const plan = await repo.planByCode(ADVANCED_PLAN)
    if (!plan || !plan.active || plan.monthlyPriceClp <= 0) throw new HttpError(422, 'Ese plan no se puede contratar.')

    const amountClp = amountFor(plan.monthlyPriceClp, months)
    const now = clock()
    const buyOrder = newBuyOrder(now)
    let created
    try {
      created = await gateway.create({ buyOrder, sessionId: store.id, amount: amountClp, returnUrl: this.deps.returnUrl })
    } catch (error) {
      logger.warn({ err: message(error), gateway: gateway.name }, 'WebPay no respondió al crear la transacción')
      throw new HttpError(502, GATEWAY_DOWN)
    }

    const payment = await db.$transaction(async (tx) => {
      const saved = await new PaymentsRepository(tx).create({
        storeId: store.id,
        planId: plan.id,
        months,
        createdById: actor.userId,
        token: created.token,
        buyOrder,
        amountClp,
        createdAt: now,
      })
      await recordAudit(tx, {
        action: 'payment.create',
        entity: 'pago',
        entityId: saved.id,
        actorId: actor.userId,
        storeId: store.id,
        newValue: { status: 'pendiente', gateway: 'webpay', plan: plan.code, months, amountClp, buyOrder },
        correlationId: actor.correlationId,
      })
      return saved
    })
    logger.info({ paymentId: payment.id, amountClp, months }, 'pago WebPay creado')
    return { url: created.url, token: created.token }
  }

  async list(actor: Actor): Promise<PaymentDto[]> {
    const repo = new PaymentsRepository(this.deps.db)
    const store = await repo.storeOfUser(actor.userId)
    if (!store) throw new HttpError(409, NO_STORE)
    const rows = await repo.recentOfStore(store.id, RECENT_PAYMENTS)
    return rows.map((row) => ({
      id: row.id,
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

  /** Cierra un pago pendiente y, si se aprobó, activa o extiende el plan en la misma transacción. */
  private async close(
    tx: Prisma.TransactionClient,
    payment: PaymentRow,
    outcome: Exclude<PaymentStatus, 'pendiente'>,
    result: WebpayResult | null,
    source: Source,
    correlationId?: string,
    note?: string,
  ): Promise<void> {
    const repo = new PaymentsRepository(tx)
    const now = this.deps.clock()
    let subscriptionId: string | null = null
    let activation = null
    if (outcome === 'aprobado') {
      if (!payment.storeId || !payment.planId || !payment.months) throw new Error(`Pago ${payment.id} sin tienda, plan o meses`)
      const planCode = (await repo.planCode(payment.planId)) ?? ADVANCED_PLAN
      activation = await this.deps.plans.activateWith(tx, {
        storeId: payment.storeId,
        months: payment.months,
        planCode,
        actorId: payment.createdById,
        reason: APPROVED_REASON,
        ...(correlationId && { correlationId }),
      })
      subscriptionId = activation.subscriptionId
    }
    await repo.saveResult(payment.id, {
      status: outcome,
      authorizationCode: result?.authorizationCode ?? null,
      cardLast4: result?.cardLast4 ?? null,
      responseCode: result?.responseCode ?? null,
      detail: technicalDetail(result, note ?? (source === 'conciliacion' ? 'conciliación' : undefined)) || null,
      paidAt: outcome === 'aprobado' ? now : null,
      subscriptionId,
      reconciled: true,
    })
    await recordAudit(tx, {
      action: 'payment.update',
      entity: 'pago',
      entityId: payment.id,
      actorId: null,
      storeId: payment.storeId,
      previousValue: { status: payment.status },
      newValue: {
        status: outcome,
        source,
        responseCode: result?.responseCode ?? null,
        cardLast4: result?.cardLast4 ?? null,
        ...(activation && { lastDay: activation.lastDay, renewal: activation.extended }),
      },
      reason: source === 'retorno' ? 'Retorno de WebPay' : 'Conciliación de WebPay',
      ...(correlationId && { correlationId }),
    })
    this.deps.logger.info({ paymentId: payment.id, status: outcome, source }, 'pago WebPay cerrado')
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
