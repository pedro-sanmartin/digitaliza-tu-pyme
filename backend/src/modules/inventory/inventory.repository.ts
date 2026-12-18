import { Prisma } from '../../generated/prisma/client.js'
import { PAGE_SIZE } from '../products/products.schemas.js'
import { likeEscape, normalizeSearch, searchable } from '../products/products.repository.js'
import { MOVEMENTS_LIMIT, type InventoryFilter, type MovementType } from './inventory.schemas.js'

/** Acceso a datos del inventario (rutas → servicio → repositorio). Siempre dentro de la tienda dueña. */

export interface InventoryRow {
  productId: string
  name: string
  sku: string | null
  imageUrl: string | null
  published: boolean
  currentStock: number
  minimumStock: number
  updatedAt: Date
}

export interface InventorySummaryRow {
  total: number
  inStock: number
  normal: number
  lowStock: number
  outOfStock: number
}

/** Inventario bloqueado para un cambio de stock o de mínimo. */
export interface LockedInventory {
  id: string
  currentStock: number
  minimumStock: number
}

export interface MovementRow {
  id: string
  type: string
  quantity: number
  reason: string | null
  createdAt: Date
}

const STOCK = Prisma.sql`coalesce(i.stock_actual, 0)`
const MINIMUM = Prisma.sql`coalesce(i.stock_minimo, 0)`

/** Columnas del ítem; un producto sin fila de inventario cuenta con stock y mínimo 0. */
const ITEM_COLUMNS = Prisma.sql`
  p.id AS "productId", p.nombre AS "name", p.sku, p.imagen_url AS "imageUrl", p.publicado AS "published",
  ${STOCK} AS "currentStock", ${MINIMUM} AS "minimumStock",
  coalesce(i.actualizado_en, p.actualizado_en) AS "updatedAt"`

const FROM_PRODUCTS = Prisma.sql`FROM productos p LEFT JOIN inventarios i ON i.producto_id = p.id`

/** Filtro por estado del stock (RB-03): agotado si es 0; bajo si es menor o igual al mínimo. */
function filterCondition(filter: InventoryFilter): Prisma.Sql | null {
  switch (filter) {
    case 'agotado':
      return Prisma.sql`${STOCK} = 0`
    case 'stock_bajo':
      return Prisma.sql`${STOCK} > 0 AND ${STOCK} <= ${MINIMUM}`
    case 'disponible':
      return Prisma.sql`${STOCK} > ${MINIMUM}`
    case 'todos':
      return null
  }
}

/** Primero lo urgente (agotado, stock bajo, disponible) y, dentro de cada estado, por nombre sin tildes. */
const URGENT_FIRST = Prisma.sql`
  ORDER BY CASE WHEN ${STOCK} = 0 THEN 0 WHEN ${STOCK} <= ${MINIMUM} THEN 1 ELSE 2 END,
           ${searchable(Prisma.sql`p.nombre`)}, p.id`

export class InventoryRepository {
  constructor(private readonly tx: Prisma.TransactionClient) {}

  async storeIdOfUser(userId: string): Promise<string | null> {
    return (await this.tx.store.findUnique({ where: { userId }, select: { id: true } }))?.id ?? null
  }

  private where(storeId: string, filter: InventoryFilter, search: string | undefined): Prisma.Sql {
    const conditions: Prisma.Sql[] = [Prisma.sql`p.tienda_id = ${storeId}::uuid`]
    const normalized = search ? normalizeSearch(search) : ''
    if (normalized) {
      const pattern = `%${likeEscape(normalized)}%`
      conditions.push(
        Prisma.sql`(${searchable(Prisma.sql`p.nombre`)} LIKE ${pattern} ESCAPE '\\' OR ${searchable(Prisma.sql`coalesce(p.sku, '')`)} LIKE ${pattern} ESCAPE '\\')`,
      )
    }
    const byStatus = filterCondition(filter)
    if (byStatus) conditions.push(byStatus)
    return Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
  }

  async list(
    storeId: string,
    filter: InventoryFilter,
    search: string | undefined,
    page: number,
  ): Promise<{ rows: InventoryRow[]; total: number }> {
    const where = this.where(storeId, filter, search)
    const [rows, counts] = await Promise.all([
      this.tx.$queryRaw<InventoryRow[]>`
        SELECT ${ITEM_COLUMNS} ${FROM_PRODUCTS} ${where} ${URGENT_FIRST}
        LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
      this.tx.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total ${FROM_PRODUCTS} ${where}`,
    ])
    return { rows, total: counts[0]?.total ?? 0 }
  }

  /** Todas las filas del filtro, sin paginar (exportación CSV). */
  exportRows(storeId: string, filter: InventoryFilter, search: string | undefined): Promise<InventoryRow[]> {
    return this.tx.$queryRaw<InventoryRow[]>`
      SELECT ${ITEM_COLUMNS} ${FROM_PRODUCTS} ${this.where(storeId, filter, search)} ${URGENT_FIRST}`
  }

  /** Contadores de toda la tienda, sin filtros. */
  async summary(storeId: string): Promise<InventorySummaryRow> {
    const rows = await this.tx.$queryRaw<InventorySummaryRow[]>`
      SELECT count(*)::int AS "total",
             (count(*) FILTER (WHERE ${STOCK} > 0))::int AS "inStock",
             (count(*) FILTER (WHERE ${STOCK} > ${MINIMUM}))::int AS "normal",
             (count(*) FILTER (WHERE ${STOCK} > 0 AND ${STOCK} <= ${MINIMUM}))::int AS "lowStock",
             (count(*) FILTER (WHERE ${STOCK} = 0))::int AS "outOfStock"
      ${FROM_PRODUCTS}
      WHERE p.tienda_id = ${storeId}::uuid`
    return rows[0] ?? { total: 0, inStock: 0, normal: 0, lowStock: 0, outOfStock: 0 }
  }

  async item(productId: string, storeId: string): Promise<InventoryRow | null> {
    const rows = await this.tx.$queryRaw<InventoryRow[]>`
      SELECT ${ITEM_COLUMNS} ${FROM_PRODUCTS}
      WHERE p.id = ${productId}::uuid AND p.tienda_id = ${storeId}::uuid`
    return rows[0] ?? null
  }

  /**
   * Bloquea el inventario del producto hasta el fin de la transacción (`FOR UPDATE`): dos cambios
   * simultáneos se aplican uno después del otro. Si el producto no tiene fila, la crea con stock 0.
   * `null` si el producto no existe en la tienda.
   */
  async lock(productId: string, storeId: string): Promise<LockedInventory | null> {
    const owned = await this.tx.product.count({ where: { id: productId, storeId } })
    if (owned === 0) return null
    await this.tx.$executeRaw`
      INSERT INTO inventarios (producto_id, actualizado_en) VALUES (${productId}::uuid, now())
      ON CONFLICT (producto_id) DO NOTHING`
    const rows = await this.tx.$queryRaw<LockedInventory[]>`
      SELECT id, stock_actual AS "currentStock", stock_minimo AS "minimumStock"
      FROM inventarios WHERE producto_id = ${productId}::uuid
      FOR UPDATE`
    return rows[0] ?? null
  }

  /** Nuevo stock y su movimiento (la cantidad del movimiento lleva el signo solo en un ajuste). */
  async changeStock(inventoryId: string, stock: number, movement: { type: MovementType; quantity: number; reason: string | null }) {
    await this.tx.inventory.update({ where: { id: inventoryId }, data: { currentStock: stock } })
    await this.tx.inventoryMovement.create({
      data: { inventoryId, type: movement.type, quantity: movement.quantity, reason: movement.reason },
    })
  }

  async setMinimum(inventoryId: string, minimumStock: number): Promise<void> {
    await this.tx.inventory.update({ where: { id: inventoryId }, data: { minimumStock } })
  }

  /** Últimos movimientos del producto, del más nuevo al más antiguo. */
  movements(productId: string): Promise<MovementRow[]> {
    return this.tx.inventoryMovement.findMany({
      where: { inventory: { productId } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MOVEMENTS_LIMIT,
      select: { id: true, type: true, quantity: true, reason: true, createdAt: true },
    })
  }
}
