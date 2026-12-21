import { Prisma } from '../../generated/prisma/client.js'
import { PAGE_SIZE, type ListProductsQuery } from './products.schemas.js'

/** Acceso a datos de productos (rutas → servicio → repositorio). Siempre dentro de la tienda dueña. */

export interface StorePlan {
  id: string
  planName: string
  productLimit: number | null
}

export interface NewProduct {
  storeId: string
  name: string
  description: string | null
  priceClp: number
  sku: string | null
  categoryId: number | null
  imageUrl: string | null
  published: boolean
  stock: number
  minimumStock: number
}

export type ProductChanges = Partial<
  Pick<NewProduct, 'name' | 'description' | 'priceClp' | 'sku' | 'categoryId' | 'imageUrl' | 'published'>
>

const PRODUCT_SELECT = {
  id: true,
  name: true,
  description: true,
  sku: true,
  priceClp: true,
  imageUrl: true,
  published: true,
  categoryId: true,
  createdAt: true,
  updatedAt: true,
  category: { select: { id: true, name: true } },
  inventory: { select: { currentStock: true, minimumStock: true } },
} as const

export type ProductRecord = Prisma.ProductGetPayload<{ select: typeof PRODUCT_SELECT }>

export interface ProductListRow {
  id: string
  name: string
  sku: string | null
  priceClp: number
  imageUrl: string | null
  published: boolean
  categoryId: number | null
  categoryName: string | null
  currentStock: number
  minimumStock: number
  sold: number
}

/** Minúsculas y sin tildes, igual que `searchable()` en SQL. */
export function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

/** Escapa los comodines de LIKE (`%`, `_` y `\`). */
export const likeEscape = (value: string): string => value.replace(/[\\%_]/g, (char) => `\\${char}`)

export const searchable = (column: Prisma.Sql) =>
  Prisma.sql`translate(lower(${column}), 'áéíóúüñàèìòù', 'aeiouunaeiou')`

/** Ventas por producto desde `since`, sin pedidos cancelados ("Más vendidos", decisión 4). */
export const soldSince = (storeId: string, since: Date) => Prisma.sql`
  SELECT dv.producto_id, SUM(dv.cantidad)::int AS units
  FROM detalle_ventas dv
  JOIN ventas v ON v.id = dv.venta_id
  WHERE v.tienda_id = ${storeId}::uuid AND v.estado <> 'cancelado' AND v.creado_en >= ${since}
  GROUP BY dv.producto_id`

export class ProductsRepository {
  constructor(private readonly tx: Prisma.TransactionClient) {}

  /**
   * Tienda del usuario con su plan, bloqueando su fila hasta el fin de la transacción: dos altas
   * simultáneas cuentan los productos una después de la otra (límite del plan, RB-01).
   */
  async lockStoreOfUser(userId: string): Promise<StorePlan | null> {
    return this.storeOfUser(userId, true)
  }

  async storeOfUser(userId: string, lock = false): Promise<StorePlan | null> {
    const rows = await this.tx.$queryRaw<{ id: string; plan_name: string; product_limit: number | null }[]>`
      SELECT t.id, p.nombre AS plan_name, p.limite_productos AS product_limit
      FROM tiendas t JOIN planes p ON p.id = t.plan_id
      WHERE t.usuario_id = ${userId}::uuid
      ${lock ? Prisma.sql`FOR UPDATE OF t` : Prisma.empty}`
    const row = rows[0]
    return row ? { id: row.id, planName: row.plan_name, productLimit: row.product_limit } : null
  }

  countProducts(storeId: string): Promise<number> {
    return this.tx.product.count({ where: { storeId } })
  }

  async categoryBelongsTo(categoryId: number, storeId: string): Promise<boolean> {
    return (await this.tx.category.count({ where: { id: categoryId, storeId } })) > 0
  }

  findOwned(id: string, storeId: string): Promise<ProductRecord | null> {
    return this.tx.product.findFirst({ where: { id, storeId }, select: PRODUCT_SELECT })
  }

  async hasSales(productId: string): Promise<boolean> {
    return (await this.tx.orderItem.count({ where: { productId } })) > 0
  }

  async soldOf(productId: string, storeId: string, since: Date): Promise<number> {
    const rows = await this.tx.$queryRaw<{ units: number }[]>`
      SELECT units FROM (${soldSince(storeId, since)}) s WHERE s.producto_id = ${productId}::uuid`
    return rows[0]?.units ?? 0
  }

  create(data: NewProduct): Promise<ProductRecord> {
    return this.tx.product.create({
      data: {
        storeId: data.storeId,
        name: data.name,
        description: data.description,
        priceClp: data.priceClp,
        sku: data.sku,
        categoryId: data.categoryId,
        imageUrl: data.imageUrl,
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

  update(id: string, changes: ProductChanges): Promise<ProductRecord> {
    return this.tx.product.update({ where: { id }, data: changes, select: PRODUCT_SELECT })
  }

  /** Borra el producto; su inventario y sus movimientos caen en cascada (FK de la migración inicial). */
  async delete(id: string): Promise<void> {
    await this.tx.product.delete({ where: { id } })
  }

  /** Lista paginada con búsqueda, filtros por estado del stock (RB-03), categoría y "Más vendidos". */
  async list(storeId: string, query: ListProductsQuery, since: Date): Promise<{ rows: ProductListRow[]; total: number }> {
    const conditions: Prisma.Sql[] = [Prisma.sql`p.tienda_id = ${storeId}::uuid`]
    const search = query.buscar ? normalizeSearch(query.buscar) : ''
    if (search) {
      const pattern = `%${likeEscape(search)}%`
      conditions.push(
        Prisma.sql`(${searchable(Prisma.sql`p.nombre`)} LIKE ${pattern} ESCAPE '\\' OR ${searchable(Prisma.sql`coalesce(p.sku, '')`)} LIKE ${pattern} ESCAPE '\\')`,
      )
    }
    if (query.categoria === 'sin') conditions.push(Prisma.sql`p.categoria_id IS NULL`)
    else if (query.categoria !== undefined) conditions.push(Prisma.sql`p.categoria_id = ${query.categoria}`)

    const stock = Prisma.sql`coalesce(i.stock_actual, 0)`
    const minimum = Prisma.sql`coalesce(i.stock_minimo, 0)`
    switch (query.filtro) {
      case 'agotado':
        conditions.push(Prisma.sql`${stock} = 0`)
        break
      case 'stock_bajo':
        conditions.push(Prisma.sql`${stock} > 0 AND ${stock} <= ${minimum}`)
        break
      case 'disponible':
        conditions.push(Prisma.sql`${stock} > ${minimum}`)
        break
      case 'mas_vendidos':
        conditions.push(Prisma.sql`coalesce(s.units, 0) > 0`)
        break
      case 'todos':
        break
    }

    const where = Prisma.join(conditions, ' AND ')
    const from = Prisma.sql`
      FROM productos p
      LEFT JOIN inventarios i ON i.producto_id = p.id
      LEFT JOIN categorias c ON c.id = p.categoria_id
      LEFT JOIN (${soldSince(storeId, since)}) s ON s.producto_id = p.id
      WHERE ${where}`
    const order =
      query.filtro === 'mas_vendidos'
        ? Prisma.sql`ORDER BY s.units DESC, p.nombre ASC, p.id`
        : Prisma.sql`ORDER BY p.creado_en DESC, p.id`

    const [rows, counts] = await Promise.all([
      this.tx.$queryRaw<ProductListRow[]>`
        SELECT p.id, p.nombre AS "name", p.sku, p.precio_clp AS "priceClp", p.imagen_url AS "imageUrl",
               p.publicado AS "published", c.id AS "categoryId", c.nombre AS "categoryName",
               ${stock} AS "currentStock", ${minimum} AS "minimumStock", coalesce(s.units, 0)::int AS "sold"
        ${from}
        ${order}
        LIMIT ${PAGE_SIZE} OFFSET ${(query.pagina - 1) * PAGE_SIZE}`,
      this.tx.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total ${from}`,
    ])
    return { rows, total: counts[0]?.total ?? 0 }
  }
}
