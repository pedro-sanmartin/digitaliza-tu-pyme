import type { Prisma, PrismaClient } from '../../generated/prisma/client.js'

/** Acceso a datos de tiendas (rutas → servicio → repositorio). Siempre por el usuario dueño. */

type Db = PrismaClient | Prisma.TransactionClient

const STORE_SELECT = {
  id: true,
  userId: true,
  name: true,
  slug: true,
  category: true,
  primaryColor: true,
  secondaryColor: true,
  paymentMethods: true,
  onboardingStatus: true,
  plan: { select: { code: true, name: true, productLimit: true } },
  user: { select: { phone: true } },
} as const

export type StoreRecord = Prisma.StoreGetPayload<{ select: typeof STORE_SELECT }>

export interface ProductCounts {
  total: number
  published: number
}

export interface NewStore {
  userId: string
  planId: number
  name: string
  slug: string
  category: string
  onboardingStatus: string
}

export class StoresRepository {
  constructor(private readonly db: Db) {}

  findByUserId(userId: string): Promise<StoreRecord | null> {
    return this.db.store.findUnique({ where: { userId }, select: STORE_SELECT })
  }

  async hasStore(userId: string): Promise<boolean> {
    return (await this.db.store.count({ where: { userId } })) > 0
  }

  async productCounts(storeId: string): Promise<ProductCounts> {
    const [total, published] = await Promise.all([
      this.db.product.count({ where: { storeId } }),
      this.db.product.count({ where: { storeId, published: true } }),
    ])
    return { total, published }
  }

  /** Slugs ocupados que empiezan con `prefix` (los candidatos con sufijo comparten ese prefijo). */
  async slugsStartingWith(prefix: string): Promise<Set<string>> {
    const rows = await this.db.store.findMany({
      where: { slug: { startsWith: prefix } },
      select: { slug: true },
    })
    return new Set(rows.map((row) => row.slug))
  }

  findStoreIdBySlug(slug: string): Promise<{ id: string; userId: string } | null> {
    return this.db.store.findUnique({ where: { slug }, select: { id: true, userId: true } })
  }

  findPlanByCode(code: string): Promise<{ id: number } | null> {
    return this.db.plan.findUnique({ where: { code }, select: { id: true } })
  }

  async create(data: NewStore): Promise<{ id: string }> {
    return this.db.store.create({ data, select: { id: true } })
  }

  async createSubscription(storeId: string, planId: number, startsAt: Date): Promise<void> {
    await this.db.subscription.create({ data: { storeId, planId, status: 'activa', startsAt } })
  }

  async update(storeId: string, data: Prisma.StoreUpdateInput): Promise<void> {
    await this.db.store.update({ where: { id: storeId }, data })
  }

  async updateUserPhone(userId: string, phone: string): Promise<void> {
    await this.db.user.update({ where: { id: userId }, data: { phone } })
  }
}
