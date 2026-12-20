import { Prisma } from '../../generated/prisma/client.js'
import { PAGE_SIZE } from '../products/products.schemas.js'
import { likeEscape, normalizeSearch, searchable } from '../products/products.repository.js'
import { codeNumber } from './orders.rules.js'
import type { OrderFilter, OrderStatus } from './orders.schemas.js'

/** Acceso a datos de los pedidos (spec 3A-1). Siempre dentro de la tienda dueña. */

export interface OrderListRow {
  id: string
  orderCode: string
  customerName: string
  channel: string
  totalClp: number
  status: string
  createdAt: Date
  lines: { name: string; quantity: number }[]
}

export interface OrderSummaryRow {
  total: number
  nuevo: number
  en_preparacion: number
  despachado: number
  entregado: number
  cancelado: number
  deliveredToday: number
}

export interface LockedOrder {
  id: string
  orderCode: string
  status: OrderStatus
}

export interface OrderLineRow {
  productId: string
  name: string
  quantity: number
  unitPriceClp: number
  subtotalClp: number
}

export interface StoreProductRow {
  id: string
  name: string
  priceClp: number
  currentStock: number
  published: boolean
}

export class OrdersRepository {
  constructor(private readonly tx: Prisma.TransactionClient) {}

  async storeIdOfUser(userId: string): Promise<string | null> {
    return (await this.tx.store.findUnique({ where: { userId }, select: { id: true } }))?.id ?? null
  }

  private where(storeId: string, filter: OrderFilter, search: string | undefined): Prisma.Sql {
    const conditions: Prisma.Sql[] = [Prisma.sql`v.tienda_id = ${storeId}::uuid`]
    if (filter !== 'todos') conditions.push(Prisma.sql`v.estado = ${filter}`)
    const normalized = search ? normalizeSearch(search) : ''
    if (normalized) {
      const pattern = `%${likeEscape(normalized)}%`
      conditions.push(
        Prisma.sql`(${searchable(Prisma.sql`v.cliente_nombre`)} LIKE ${pattern} ESCAPE '\\' OR lower(v.codigo_orden) LIKE ${pattern} ESCAPE '\\')`,
      )
    }
    return Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
  }

  /** Del más nuevo al más antiguo, con las líneas de mayor a menor subtotal. */
  async list(
    storeId: string,
    filter: OrderFilter,
    search: string | undefined,
    page: number,
  ): Promise<{ rows: OrderListRow[]; total: number }> {
    const where = this.where(storeId, filter, search)
    const [rows, counts] = await Promise.all([
      this.tx.$queryRaw<OrderListRow[]>`
        SELECT v.id, v.codigo_orden AS "orderCode", v.cliente_nombre AS "customerName", v.canal_origen AS "channel",
               v.total_clp AS "totalClp", v.estado AS "status", v.creado_en AS "createdAt",
               coalesce((
                 SELECT json_agg(json_build_object('name', p.nombre, 'quantity', d.cantidad)
                                 ORDER BY d.subtotal_clp DESC, p.nombre)
                 FROM detalle_ventas d JOIN productos p ON p.id = d.producto_id
                 WHERE d.venta_id = v.id
               ), '[]'::json) AS "lines"
        FROM ventas v ${where}
        ORDER BY v.creado_en DESC, v.id
        LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
      this.tx.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total FROM ventas v ${where}`,
    ])
    return { rows, total: counts[0]?.total ?? 0 }
  }

  /** Contadores de toda la tienda; "entregados hoy" desde `todayStart` (medianoche de Chile). */
  async summary(storeId: string, todayStart: Date): Promise<OrderSummaryRow> {
    const rows = await this.tx.$queryRaw<OrderSummaryRow[]>`
      SELECT count(*)::int AS "total",
             (count(*) FILTER (WHERE estado = 'nuevo'))::int AS "nuevo",
             (count(*) FILTER (WHERE estado = 'en_preparacion'))::int AS "en_preparacion",
             (count(*) FILTER (WHERE estado = 'despachado'))::int AS "despachado",
             (count(*) FILTER (WHERE estado = 'entregado'))::int AS "entregado",
             (count(*) FILTER (WHERE estado = 'cancelado'))::int AS "cancelado",
             (count(*) FILTER (WHERE entregado_en >= ${todayStart}))::int AS "deliveredToday"
      FROM ventas WHERE tienda_id = ${storeId}::uuid`
    return (
      rows[0] ?? { total: 0, nuevo: 0, en_preparacion: 0, despachado: 0, entregado: 0, cancelado: 0, deliveredToday: 0 }
    )
  }

  findOwned(id: string, storeId: string) {
    return this.tx.order.findFirst({
      where: { id, storeId },
      select: {
        id: true,
        orderCode: true,
        status: true,
        channel: true,
        customerName: true,
        customerPhone: true,
        customerEmail: true,
        subtotalClp: true,
        totalClp: true,
        createdAt: true,
        deliveredAt: true,
      },
    })
  }

  lines(orderId: string): Promise<OrderLineRow[]> {
    return this.tx.$queryRaw<OrderLineRow[]>`
      SELECT d.producto_id AS "productId", p.nombre AS "name", d.cantidad AS "quantity",
             d.precio_unitario_clp AS "unitPriceClp", d.subtotal_clp AS "subtotalClp"
      FROM detalle_ventas d JOIN productos p ON p.id = d.producto_id
      WHERE d.venta_id = ${orderId}::uuid
      ORDER BY d.subtotal_clp DESC, p.nombre`
  }

  /** Bloquea el pedido hasta el fin de la transacción: dos cambios de estado van uno después del otro. */
  async lock(id: string, storeId: string): Promise<LockedOrder | null> {
    const rows = await this.tx.$queryRaw<LockedOrder[]>`
      SELECT id, codigo_orden AS "orderCode", estado AS "status"
      FROM ventas WHERE id = ${id}::uuid AND tienda_id = ${storeId}::uuid
      FOR UPDATE`
    return rows[0] ?? null
  }

  async setStatus(id: string, status: OrderStatus, deliveredAt: Date | null): Promise<void> {
    await this.tx.order.update({ where: { id }, data: { status, deliveredAt } })
  }

  /** Productos de la tienda con su precio, stock (sin fila de inventario cuentan con 0) y si están publicados. */
  storeProducts(storeId: string, productIds: string[]): Promise<StoreProductRow[]> {
    if (productIds.length === 0) return Promise.resolve([])
    return this.tx.$queryRaw<StoreProductRow[]>`
      SELECT p.id, p.nombre AS "name", p.precio_clp AS "priceClp", coalesce(i.stock_actual, 0) AS "currentStock",
             p.publicado AS "published"
      FROM productos p LEFT JOIN inventarios i ON i.producto_id = p.id
      WHERE p.tienda_id = ${storeId}::uuid AND p.id IN (${Prisma.join(productIds.map((id) => Prisma.sql`${id}::uuid`))})`
  }

  /**
   * Bloquea la fila de la tienda y devuelve el mayor número de código usado: dos pedidos simultáneos
   * calculan su correlativo uno después del otro (decisión 4).
   */
  async lockLastCodeNumber(storeId: string): Promise<number> {
    await this.tx.$queryRaw`SELECT id FROM tiendas WHERE id = ${storeId}::uuid FOR UPDATE`
    const rows = await this.tx.$queryRaw<{ code: string }[]>`
      SELECT codigo_orden AS "code" FROM ventas
      WHERE tienda_id = ${storeId}::uuid AND codigo_orden ~ '^#[0-9]+$'
      ORDER BY length(codigo_orden) DESC, codigo_orden DESC
      LIMIT 1`
    const code = rows[0]?.code
    return code ? (codeNumber(code) ?? 0) : 0
  }

  async create(data: {
    storeId: string
    orderCode: string
    customerName: string
    customerPhone: string | null
    customerEmail: string | null
    channel: string
    totalClp: number
    createdAt: Date
    lines: { productId: string; quantity: number; unitPriceClp: number }[]
  }): Promise<string> {
    const order = await this.tx.order.create({
      data: {
        storeId: data.storeId,
        orderCode: data.orderCode,
        customerName: data.customerName,
        customerPhone: data.customerPhone,
        customerEmail: data.customerEmail,
        channel: data.channel,
        subtotalClp: data.totalClp,
        totalClp: data.totalClp,
        status: 'nuevo',
        createdAt: data.createdAt,
        items: {
          create: data.lines.map((line) => ({
            productId: line.productId,
            quantity: line.quantity,
            unitPriceClp: line.unitPriceClp,
            subtotalClp: line.quantity * line.unitPriceClp,
          })),
        },
      },
      select: { id: true },
    })
    return order.id
  }
}
