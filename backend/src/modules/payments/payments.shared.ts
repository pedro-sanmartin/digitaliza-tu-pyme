import type { Logger } from 'pino'
import type { Prisma } from '../../generated/prisma/client.js'
import { recordAudit } from '../../shared/audit/audit.js'
import type { Actor } from '../../shared/auth/actor.js'
import type { Clock } from '../../shared/clock.js'
import { HttpError } from '../../shared/http/problem.js'
import { ADVANCED_PLAN } from '../plans/plans.rules.js'
import type { PlansService } from '../plans/plans.service.js'
import { PaymentsRepository, type GatewayCode, type PaymentRow } from './payments.repository.js'
import { amountFor, isPayableMonths, type PaymentStatus } from './payments.rules.js'

/** Lo que comparten WebPay (4B-1) y Mercado Pago (4C-1): cotizar el plan y cerrar un pago. */

export const NO_STORE = 'Crea tu tienda antes de contratar un plan.'
export const INVALID_MONTHS = 'Elige 1, 3, 6 o 12 meses.'
/** Las pasarelas se llaman dentro de la transacción: margen sobre los 5 s por defecto de Prisma. */
export const TRANSACTION_TIMEOUT_MS = 30_000

export const GATEWAY_LABELS: Record<GatewayCode, string> = { webpay: 'WebPay', mercadopago: 'Mercado Pago' }

/** Lo que ve la persona al volver de la pasarela (`/cuenta?pago=…`). */
export type ReturnResult = PaymentStatus | 'error'

export type CloseSource = 'retorno' | 'webhook' | 'conciliacion'

const SOURCE_LABELS: Record<CloseSource, string> = { retorno: 'Retorno', webhook: 'Webhook', conciliacion: 'Conciliación' }

export interface ReconcileResult {
  /** Pagos cerrados en esta pasada (aprobados, rechazados o anulados). */
  closed: number
  approved: number
  failures: { paymentId: string; message: string }[]
}

export interface Quote {
  storeId: string
  planId: number
  planCode: string
  amountClp: number
}

export const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** Tienda de la sesión y monto del Plan Emprendedor por los meses pedidos (siempre desde la base). */
export async function quoteSubscription(db: Prisma.TransactionClient, actor: Actor, months: number): Promise<Quote> {
  if (!isPayableMonths(months)) throw new HttpError(422, INVALID_MONTHS)
  const repo = new PaymentsRepository(db)
  const store = await repo.storeOfUser(actor.userId)
  if (!store) throw new HttpError(409, NO_STORE)
  const plan = await repo.planByCode(ADVANCED_PLAN)
  if (!plan || !plan.active || plan.monthlyPriceClp <= 0) throw new HttpError(422, 'Ese plan no se puede contratar.')
  return { storeId: store.id, planId: plan.id, planCode: plan.code, amountClp: amountFor(plan.monthlyPriceClp, months) }
}

export interface CloseDetails {
  authorizationCode?: string | null
  cardLast4?: string | null
  responseCode?: number | null
  gatewayPaymentId?: string | null
  /** Detalle técnico (`pagos.detalle`, máx. 500, sin datos personales). */
  detail: string | null
  /** Datos extra para la auditoría. */
  audit?: Record<string, unknown>
}

export interface CloseDeps {
  clock: Clock
  logger: Logger
  plans: PlansService
}

/** Cierra un pago y, si se aprobó, activa o extiende el plan en la misma transacción, con auditoría. */
export async function closePayment(
  tx: Prisma.TransactionClient,
  deps: CloseDeps,
  payment: PaymentRow,
  outcome: Exclude<PaymentStatus, 'pendiente'>,
  details: CloseDetails,
  source: CloseSource,
  correlationId?: string,
): Promise<void> {
  const repo = new PaymentsRepository(tx)
  const now = deps.clock()
  const label = GATEWAY_LABELS[payment.gateway as GatewayCode] ?? payment.gateway
  let subscriptionId: string | null = null
  let activation = null
  if (outcome === 'aprobado') {
    if (!payment.storeId || !payment.planId || !payment.months) throw new Error(`Pago ${payment.id} sin tienda, plan o meses`)
    const planCode = (await repo.planCode(payment.planId)) ?? ADVANCED_PLAN
    activation = await deps.plans.activateWith(tx, {
      storeId: payment.storeId,
      months: payment.months,
      planCode,
      actorId: payment.createdById,
      reason: `Pago ${label} aprobado`,
      ...(correlationId && { correlationId }),
    })
    subscriptionId = activation.subscriptionId
  }
  await repo.saveResult(payment.id, {
    status: outcome,
    authorizationCode: details.authorizationCode ?? null,
    cardLast4: details.cardLast4 ?? null,
    responseCode: details.responseCode ?? null,
    detail: details.detail,
    paidAt: outcome === 'aprobado' ? now : null,
    subscriptionId,
    ...(details.gatewayPaymentId !== undefined && { gatewayPaymentId: details.gatewayPaymentId }),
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
      responseCode: details.responseCode ?? null,
      cardLast4: details.cardLast4 ?? null,
      ...details.audit,
      ...(activation && { lastDay: activation.lastDay, renewal: activation.extended }),
    },
    reason: `${SOURCE_LABELS[source]} de ${label}`,
    ...(correlationId && { correlationId }),
  })
  deps.logger.info({ paymentId: payment.id, gateway: payment.gateway, status: outcome, source }, 'pago cerrado')
}

/** Crea el pago pendiente con su auditoría `payment.create`. */
export async function savePendingPayment(
  db: Prisma.TransactionClient,
  input: {
    gateway: GatewayCode
    quote: Quote
    months: number
    actor: Actor
    token: string
    buyOrder: string
    createdAt: Date
  },
): Promise<PaymentRow> {
  const { quote } = input
  const saved = await new PaymentsRepository(db).create({
    gateway: input.gateway,
    storeId: quote.storeId,
    planId: quote.planId,
    months: input.months,
    createdById: input.actor.userId,
    token: input.token,
    buyOrder: input.buyOrder,
    amountClp: quote.amountClp,
    createdAt: input.createdAt,
  })
  await recordAudit(db, {
    action: 'payment.create',
    entity: 'pago',
    entityId: saved.id,
    actorId: input.actor.userId,
    storeId: quote.storeId,
    newValue: {
      status: 'pendiente',
      gateway: input.gateway,
      plan: quote.planCode,
      months: input.months,
      amountClp: quote.amountClp,
      buyOrder: input.buyOrder,
    },
    correlationId: input.actor.correlationId,
  })
  return saved
}
