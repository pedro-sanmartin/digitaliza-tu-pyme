import type { Prisma } from '../../generated/prisma/client.js'
import type { PaymentStatus } from './payments.rules.js'

/** Acceso a datos de los pagos de la suscripción (specs 4B-1 y 4C-1). Siempre por la tienda indicada. */

export const WEBPAY = 'webpay'
export const MERCADOPAGO = 'mercadopago'
export type GatewayCode = typeof WEBPAY | typeof MERCADOPAGO

export interface PaymentRow {
  id: string
  gateway: string
  storeId: string | null
  planId: number | null
  months: number | null
  createdById: string | null
  externalReference: string
  buyOrder: string | null
  amountClp: number
  status: string
  createdAt: Date
}

const PAYMENT_FIELDS = {
  id: true,
  gateway: true,
  storeId: true,
  planId: true,
  months: true,
  createdById: true,
  externalReference: true,
  buyOrder: true,
  amountClp: true,
  status: true,
  createdAt: true,
} as const

export interface PaymentListRow {
  id: string
  gateway: string
  months: number | null
  amountClp: number
  status: string
  cardLast4: string | null
  createdAt: Date
  paidAt: Date | null
}

export interface NewPayment {
  gateway: GatewayCode
  storeId: string
  planId: number
  months: number
  createdById: string
  /** Token de WebPay o id de la preferencia de Mercado Pago. */
  token: string
  buyOrder: string
  amountClp: number
  /** Reloj de la app: la conciliación compara contra él. */
  createdAt: Date
}

export interface PaymentResultUpdate {
  status: PaymentStatus
  authorizationCode?: string | null
  cardLast4?: string | null
  responseCode?: number | null
  detail?: string | null
  paidAt?: Date | null
  subscriptionId?: string | null
  gatewayPaymentId?: string | null
  reconciled?: boolean
}

export class PaymentsRepository {
  constructor(private readonly tx: Prisma.TransactionClient) {}

  storeOfUser(userId: string): Promise<{ id: string } | null> {
    return this.tx.store.findUnique({ where: { userId }, select: { id: true } })
  }

  planByCode(code: string): Promise<{ id: number; code: string; monthlyPriceClp: number; active: boolean } | null> {
    return this.tx.plan.findUnique({ where: { code }, select: { id: true, code: true, monthlyPriceClp: true, active: true } })
  }

  planCode(id: number): Promise<string | null> {
    return this.tx.plan.findUnique({ where: { id }, select: { code: true } }).then((plan) => plan?.code ?? null)
  }

  create(input: NewPayment): Promise<PaymentRow> {
    return this.tx.payment.create({
      data: {
        storeId: input.storeId,
        planId: input.planId,
        months: input.months,
        createdById: input.createdById,
        gateway: input.gateway,
        externalReference: input.token,
        buyOrder: input.buyOrder,
        amountClp: input.amountClp,
        createdAt: input.createdAt,
        updatedAt: input.createdAt,
      },
      select: PAYMENT_FIELDS,
    })
  }

  /** Bloquea el pago (`FOR UPDATE`) para que un doble retorno y la conciliación no lo confirmen dos veces. */
  async lockByToken(token: string, gateway: GatewayCode = WEBPAY): Promise<PaymentRow | null> {
    const rows = await this.tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM pagos WHERE pasarela = ${gateway} AND referencia_externa = ${token} FOR UPDATE`
    return rows[0] ? this.byId(rows[0].id) : null
  }

  async lockByBuyOrder(buyOrder: string, gateway: GatewayCode = WEBPAY): Promise<PaymentRow | null> {
    const rows = await this.tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM pagos WHERE pasarela = ${gateway} AND orden_compra = ${buyOrder} FOR UPDATE`
    return rows[0] ? this.byId(rows[0].id) : null
  }

  async lockById(id: string): Promise<PaymentRow | null> {
    await this.tx.$queryRaw`SELECT id FROM pagos WHERE id = ${id}::uuid FOR UPDATE`
    return this.byId(id)
  }

  private byId(id: string): Promise<PaymentRow | null> {
    return this.tx.payment.findUnique({ where: { id }, select: PAYMENT_FIELDS })
  }

  async saveResult(id: string, update: PaymentResultUpdate): Promise<void> {
    await this.tx.payment.update({ where: { id }, data: update })
  }

  /** Pendientes de la pasarela creados antes de `before` (conciliación). */
  pendingBefore(before: Date, gateway: GatewayCode = WEBPAY): Promise<{ id: string; externalReference: string; buyOrder: string | null }[]> {
    return this.tx.payment.findMany({
      where: { gateway, status: 'pendiente', createdAt: { lte: before } },
      select: { id: true, externalReference: true, buyOrder: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })
  }

  recentOfStore(storeId: string, take: number): Promise<PaymentListRow[]> {
    return this.tx.payment.findMany({
      where: { storeId },
      select: { id: true, gateway: true, months: true, amountClp: true, status: true, cardLast4: true, createdAt: true, paidAt: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take,
    })
  }
}
