import type { Prisma } from '../../generated/prisma/client.js'

/** Acceso a datos de productos (rutas → servicio → repositorio). Siempre dentro de la tienda dueña. */

export interface LockedStore {
  id: string
  planName: string
  productLimit: number | null
}

export interface NewProduct {
  storeId: string
  name: string
  priceClp: number
  categoryId: number | null
  published: boolean
  stock: number
  minimumStock: number
}

const PRODUCT_SELECT = {
  id: true,
  name: true,
  priceClp: true,
  categoryId: true,
  published: true,
  createdAt: true,
  inventory: { select: { currentStock: true, minimumStock: true } },
} as const

export type ProductRecord = Prisma.ProductGetPayload<{ select: typeof PRODUCT_SELECT }>

export class ProductsRepository {
  constructor(private readonly tx: Prisma.TransactionClient) {}

  /**
   * Tienda del usuario con su plan, bloqueando su fila hasta el fin de la transacción: dos altas
   * simultáneas cuentan los productos una después de la otra (límite del plan, RB-01).
   */
  async lockStoreOfUser(userId: string): Promise<LockedStore | null> {
    const rows = await this.tx.$queryRaw<{ id: string; plan_name: string; product_limit: number | null }[]>`
      SELECT t.id, p.nombre AS plan_name, p.limite_productos AS product_limit
      FROM tiendas t JOIN planes p ON p.id = t.plan_id
      WHERE t.usuario_id = ${userId}::uuid
      FOR UPDATE OF t`
    const row = rows[0]
    return row ? { id: row.id, planName: row.plan_name, productLimit: row.product_limit } : null
  }

  countProducts(storeId: string): Promise<number> {
    return this.tx.product.count({ where: { storeId } })
  }

  async categoryBelongsTo(categoryId: number, storeId: string): Promise<boolean> {
    return (await this.tx.category.count({ where: { id: categoryId, storeId } })) > 0
  }

  create(data: NewProduct): Promise<ProductRecord> {
    return this.tx.product.create({
      data: {
        storeId: data.storeId,
        name: data.name,
        priceClp: data.priceClp,
        categoryId: data.categoryId,
        published: data.published,
        inventory: {
          create: {
            currentStock: data.stock,
            minimumStock: data.minimumStock,
            ...(data.stock > 0 && {
              movements: { create: { type: 'entrada', quantity: data.stock, reason: 'Stock inicial' } },
            }),
          },
        },
      },
      select: PRODUCT_SELECT,
    })
  }
}
