import { Prisma } from '../../generated/prisma/client.js'
import { STORE_TIME_ZONE } from '../../shared/zoned-time.js'

/** Lecturas del dashboard (spec 2C-1). Siempre dentro de la tienda dueña; las ventas excluyen lo cancelado. */

export const RECENT_ORDERS = 5

export interface DayRow {
  date: string
  totalClp: number
  orders: number
}

export interface RecentOrderRow {
  id: string
  orderCode: string
  customerName: string
  totalClp: number
  status: string
  createdAt: Date
  itemCount: number
  firstItemName: string | null
  firstItemQuantity: number | null
}

const NOT_CANCELLED = Prisma.sql`v.estado <> 'cancelado'`

export class DashboardRepository {
  constructor(private readonly tx: Prisma.TransactionClient) {}

  /** Suma de ventas no canceladas en `[from, to)`. */
  async salesBetween(storeId: string, from: Date, to: Date): Promise<number> {
    const rows = await this.tx.$queryRaw<{ total: number }[]>`
      SELECT coalesce(sum(v.total_clp), 0)::int AS "total"
      FROM ventas v
      WHERE v.tienda_id = ${storeId}::uuid AND ${NOT_CANCELLED}
        AND v.creado_en >= ${from} AND v.creado_en < ${to}`
    return rows[0]?.total ?? 0
  }

  /** Pedidos por atender: nuevos y en preparación (decisión 3). */
  countPending(storeId: string): Promise<number> {
    return this.tx.order.count({ where: { storeId, status: { in: ['nuevo', 'en_preparacion'] } } })
  }

  /** Ventas agrupadas por día de calendario en la hora de Chile, desde `from` (solo los días con ventas). */
  async salesByDay(storeId: string, from: Date, to: Date, timeZone = STORE_TIME_ZONE): Promise<DayRow[]> {
    return this.tx.$queryRaw<DayRow[]>`
      SELECT to_char(v.creado_en AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS "date",
             sum(v.total_clp)::int AS "totalClp",
             count(*)::int AS "orders"
      FROM ventas v
      WHERE v.tienda_id = ${storeId}::uuid AND ${NOT_CANCELLED}
        AND v.creado_en >= ${from} AND v.creado_en < ${to}
      GROUP BY 1`
  }

  /** Los pedidos más nuevos con la cantidad de productos y el de mayor subtotal. */
  recentOrders(storeId: string, limit = RECENT_ORDERS): Promise<RecentOrderRow[]> {
    return this.tx.$queryRaw<RecentOrderRow[]>`
      SELECT v.id, v.codigo_orden AS "orderCode", v.cliente_nombre AS "customerName",
             v.total_clp AS "totalClp", v.estado AS "status", v.creado_en AS "createdAt",
             (SELECT count(*)::int FROM detalle_ventas d WHERE d.venta_id = v.id) AS "itemCount",
             f.nombre AS "firstItemName", f.cantidad AS "firstItemQuantity"
      FROM ventas v
      LEFT JOIN LATERAL (
        SELECT p.nombre, d.cantidad
        FROM detalle_ventas d JOIN productos p ON p.id = d.producto_id
        WHERE d.venta_id = v.id
        ORDER BY d.subtotal_clp DESC, p.nombre
        LIMIT 1
      ) f ON true
      WHERE v.tienda_id = ${storeId}::uuid
      ORDER BY v.creado_en DESC, v.id
      LIMIT ${limit}`
  }
}
