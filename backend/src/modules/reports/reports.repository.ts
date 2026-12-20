import { Prisma } from '../../generated/prisma/client.js'
import { STORE_TIME_ZONE } from '../../shared/zoned-time.js'
import type { OrderChannel } from '../orders/orders.schemas.js'
import type { ChannelTotal } from './reports.rules.js'

/**
 * Lecturas de los reportes (spec 3C-1). Siempre dentro de la tienda dueña; una venta es un pedido no
 * cancelado, por su fecha de creación (decisión 2, igual que el Inicio). Los montos se suman como
 * `bigint` para no desbordar en rangos largos.
 */

export interface ReportStore {
  id: string
  slug: string
  planName: string
  advancedReports: boolean
}

export interface TopProductRow {
  productId: string
  name: string
  units: number
  totalClp: number
}

export interface ExportRow {
  orderCode: string
  date: string
  time: string
  customerName: string
  channel: string
  status: string
  items: string
  totalClp: number
}

const SALE = Prisma.sql`v.estado <> 'cancelado'`
const inRange = (start: Date, end: Date) => Prisma.sql`v.creado_en >= ${start} AND v.creado_en < ${end}`

export class ReportsRepository {
  constructor(private readonly tx: Prisma.TransactionClient) {}

  async storeOf(userId: string): Promise<ReportStore | null> {
    const rows = await this.tx.$queryRaw<ReportStore[]>`
      SELECT t.id, t.slug, p.nombre AS "planName", p.reportes_avanzados AS "advancedReports"
      FROM tiendas t JOIN planes p ON p.id = t.plan_id
      WHERE t.usuario_id = ${userId}::uuid`
    return rows[0] ?? null
  }

  async totals(storeId: string, start: Date, end: Date): Promise<{ salesClp: number; orders: number }> {
    const rows = await this.tx.$queryRaw<{ sales: bigint; orders: number }[]>`
      SELECT coalesce(sum(v.total_clp), 0)::bigint AS "sales", count(*)::int AS "orders"
      FROM ventas v
      WHERE v.tienda_id = ${storeId}::uuid AND ${SALE} AND ${inRange(start, end)}`
    const row = rows[0]
    return { salesClp: Number(row?.sales ?? 0), orders: row?.orders ?? 0 }
  }

  async topProducts(storeId: string, start: Date, end: Date, limit: number): Promise<TopProductRow[]> {
    const rows = await this.tx.$queryRaw<{ productId: string; name: string; units: bigint; totalClp: bigint }[]>`
      SELECT p.id AS "productId", p.nombre AS "name",
             sum(d.cantidad)::bigint AS "units", sum(d.subtotal_clp)::bigint AS "totalClp"
      FROM detalle_ventas d
      JOIN ventas v ON v.id = d.venta_id
      JOIN productos p ON p.id = d.producto_id
      WHERE v.tienda_id = ${storeId}::uuid AND ${SALE} AND ${inRange(start, end)}
      GROUP BY p.id, p.nombre
      ORDER BY "units" DESC, "totalClp" DESC, p.nombre, p.id
      LIMIT ${limit}`
    return rows.map((row) => ({ ...row, units: Number(row.units), totalClp: Number(row.totalClp) }))
  }

  async channels(storeId: string, start: Date, end: Date): Promise<ChannelTotal[]> {
    const rows = await this.tx.$queryRaw<{ channel: OrderChannel; orders: number; totalClp: bigint }[]>`
      SELECT v.canal_origen AS "channel", count(*)::int AS "orders", sum(v.total_clp)::bigint AS "totalClp"
      FROM ventas v
      WHERE v.tienda_id = ${storeId}::uuid AND ${SALE} AND ${inRange(start, end)}
      GROUP BY v.canal_origen`
    return rows.map((row) => ({ ...row, totalClp: Number(row.totalClp) }))
  }

  /** Una fila por venta del período, de la más antigua a la más nueva, con fecha y hora de Chile. */
  exportRows(storeId: string, start: Date, end: Date, timeZone = STORE_TIME_ZONE): Promise<ExportRow[]> {
    return this.tx.$queryRaw<ExportRow[]>`
      SELECT v.codigo_orden AS "orderCode",
             to_char(v.creado_en AT TIME ZONE ${timeZone}, 'DD-MM-YYYY') AS "date",
             to_char(v.creado_en AT TIME ZONE ${timeZone}, 'HH24:MI') AS "time",
             v.cliente_nombre AS "customerName", v.canal_origen AS "channel", v.estado AS "status",
             v.total_clp AS "totalClp",
             coalesce((
               SELECT string_agg(d.cantidad || ' ' || p.nombre, ' + ' ORDER BY d.subtotal_clp DESC, p.nombre)
               FROM detalle_ventas d JOIN productos p ON p.id = d.producto_id
               WHERE d.venta_id = v.id
             ), '') AS "items"
      FROM ventas v
      WHERE v.tienda_id = ${storeId}::uuid AND ${SALE} AND ${inRange(start, end)}
      ORDER BY v.creado_en, v.codigo_orden`
  }
}
