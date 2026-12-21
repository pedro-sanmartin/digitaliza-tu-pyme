import type { Prisma } from '../../generated/prisma/client.js'
import { soldSince } from '../products/products.repository.js'
import type { ProductRank } from './plans.rules.js'

/** Acceso a datos de planes y suscripciones (spec 4A-1). Siempre por la tienda indicada. */

export interface PlanRow {
  id: number
  code: string
  name: string
  monthlyPriceClp: number
  productLimit: number | null
  advancedReports: boolean
  active: boolean
}

export interface SubscriptionRow {
  id: string
  planId: number
  status: string
  startsAt: Date
  endsAt: Date | null
}

export interface StoreRow {
  id: string
  slug: string
  createdAt: Date
  plan: PlanRow
}

const PLAN_FIELDS = {
  id: true,
  code: true,
  name: true,
  monthlyPriceClp: true,
  productLimit: true,
  advancedReports: true,
  active: true,
} as const

const SUBSCRIPTION_FIELDS = { id: true, planId: true, status: true, startsAt: true, endsAt: true } as const

export class PlansRepository {
  constructor(private readonly tx: Prisma.TransactionClient) {}

  activePlans(): Promise<PlanRow[]> {
    return this.tx.plan.findMany({ where: { active: true }, select: PLAN_FIELDS, orderBy: [{ monthlyPriceClp: 'asc' }, { id: 'asc' }] })
  }

  planByCode(code: string): Promise<PlanRow | null> {
    return this.tx.plan.findUnique({ where: { code }, select: PLAN_FIELDS })
  }

  planById(id: number): Promise<PlanRow | null> {
    return this.tx.plan.findUnique({ where: { id }, select: PLAN_FIELDS })
  }

  storeOfUser(userId: string): Promise<StoreRow | null> {
    return this.tx.store.findUnique({ where: { userId }, select: { id: true, slug: true, createdAt: true, plan: { select: PLAN_FIELDS } } })
  }

  storeBySlug(slug: string): Promise<StoreRow | null> {
    return this.tx.store.findUnique({ where: { slug }, select: { id: true, slug: true, createdAt: true, plan: { select: PLAN_FIELDS } } })
  }

  /** Bloquea la fila de la tienda hasta el fin de la transacción (las altas de productos usan el mismo bloqueo). */
  async lockStore(storeId: string): Promise<void> {
    await this.tx.$queryRaw`SELECT id FROM tiendas WHERE id = ${storeId}::uuid FOR UPDATE`
  }

  /** La suscripción vigente (la `activa` más nueva). */
  currentSubscription(storeId: string): Promise<SubscriptionRow | null> {
    return this.tx.subscription.findFirst({
      where: { storeId, status: 'activa' },
      select: SUBSCRIPTION_FIELDS,
      orderBy: [{ startsAt: 'desc' }, { createdAt: 'desc' }],
    })
  }

  /** El último plan pagado vencido de la tienda, para el aviso "venció". */
  lastExpired(storeId: string): Promise<{ endsAt: Date | null; plan: { name: string } } | null> {
    return this.tx.subscription.findFirst({
      where: { storeId, status: 'vencida', endsAt: { not: null } },
      select: { endsAt: true, plan: { select: { name: true } } },
      orderBy: { endsAt: 'desc' },
    })
  }

  /** Suscripciones `activa` de planes pagados cuyo término ya pasó (job de vencimiento). */
  expiredActive(now: Date): Promise<{ id: string; storeId: string; endsAt: Date | null; plan: { code: string; name: string } }[]> {
    return this.tx.subscription.findMany({
      where: { status: 'activa', endsAt: { lte: now }, plan: { monthlyPriceClp: { gt: 0 } } },
      select: { id: true, storeId: true, endsAt: true, plan: { select: { code: true, name: true } } },
      orderBy: { endsAt: 'asc' },
    })
  }

  async closeSubscription(id: string, status: 'cancelada' | 'vencida', endsAt: Date): Promise<void> {
    await this.tx.subscription.update({ where: { id }, data: { status, endsAt } })
  }

  async extendSubscription(id: string, endsAt: Date): Promise<void> {
    await this.tx.subscription.update({ where: { id }, data: { endsAt } })
  }

  async openSubscription(storeId: string, planId: number, startsAt: Date, endsAt: Date | null): Promise<string> {
    const { id } = await this.tx.subscription.create({ data: { storeId, planId, status: 'activa', startsAt, endsAt }, select: { id: true } })
    await this.tx.store.update({ where: { id: storeId }, data: { planId } })
    return id
  }

  /** Productos publicados con sus unidades vendidas desde `since` (pedidos no cancelados). */
  publishedWithSales(storeId: string, since: Date): Promise<ProductRank[]> {
    return this.tx.$queryRaw<ProductRank[]>`
      SELECT p.id, coalesce(s.units, 0)::int AS sold, p.creado_en AS "createdAt"
      FROM productos p
      LEFT JOIN (${soldSince(storeId, since)}) s ON s.producto_id = p.id
      WHERE p.tienda_id = ${storeId}::uuid AND p.publicado`
  }

  async unpublish(storeId: string, ids: string[]): Promise<void> {
    if (ids.length === 0) return
    await this.tx.product.updateMany({ where: { storeId, id: { in: ids } }, data: { published: false } })
  }
}
