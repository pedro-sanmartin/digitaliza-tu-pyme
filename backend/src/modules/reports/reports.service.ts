import type { PrismaClient } from '../../generated/prisma/client.js'
import { recordAudit } from '../../shared/audit/audit.js'
import type { Actor } from '../../shared/auth/actor.js'
import type { Clock } from '../../shared/clock.js'
import { toCsv } from '../../shared/csv.js'
import { HttpError } from '../../shared/http/problem.js'
import { calendarDateIn, STORE_TIME_ZONE } from '../../shared/zoned-time.js'
import { DashboardRepository } from '../dashboard/dashboard.repository.js'
import { changePercent, isoDate } from '../dashboard/dashboard.rules.js'
import { ReportsRepository, type ReportStore } from './reports.repository.js'
import {
  averageTicket,
  CHANNEL_LABELS,
  channelShares,
  CSV_HEADER,
  csvFilename,
  fillSeries,
  isAfter,
  parseIsoDate,
  previousRange,
  quickRange,
  seriesBuckets,
  STATUS_LABELS,

  TOP_PRODUCTS,
  toRange,
  type ReportRange,
} from './reports.rules.js'
import type { SalesReportDto, SalesReportQuery } from './reports.schemas.js'

/** Reportes de ventas (spec 3C-1). Solo lectura, salvo la auditoría de la exportación. */

const NO_STORE = 'Crea tu tienda antes de ver tus reportes.'
export const ADVANCED_ONLY = 'Los reportes avanzados son parte del Plan Emprendedor.'

export interface ReportsServiceDeps {
  db: PrismaClient
  clock: Clock
}

export interface SalesExport {
  filename: string
  content: string
}

interface Context {
  repo: ReportsRepository
  store: ReportStore
  range: ReportRange
}

export class ReportsService {
  constructor(private readonly deps: ReportsServiceDeps) {}

  async sales(actor: Actor, query: SalesReportQuery): Promise<SalesReportDto> {
    const { repo, store, range } = await this.context(actor, query, false)
    const advanced = store.advancedReports
    const previous = previousRange(range)
    const [totals, days, top, channels, before] = await Promise.all([
      repo.totals(store.id, range.start, range.end),
      new DashboardRepository(this.deps.db).salesByDay(store.id, range.start, range.end),
      repo.topProducts(store.id, range.start, range.end, TOP_PRODUCTS),
      advanced ? repo.channels(store.id, range.start, range.end) : null,
      advanced ? repo.totals(store.id, previous.start, previous.end) : null,
    ])
    const { granularity, buckets } = seriesBuckets(range.from, range.to)
    const first = top[0]
    return {
      period: { key: query.period, from: isoDate(range.from), to: isoDate(range.to), days: range.days },
      plan: { name: store.planName, advancedReports: advanced },
      summary: {
        salesClp: totals.salesClp,
        orders: totals.orders,
        averageTicketClp: averageTicket(totals.salesClp, totals.orders),
        topProduct: first ? { name: first.name, units: first.units } : null,
      },
      series: { granularity, points: fillSeries(buckets, days) },
      topProducts: top,
      comparison: before
        ? {
            from: isoDate(previous.from),
            to: isoDate(previous.to),
            salesClp: before.salesClp,
            changePercent: changePercent(totals.salesClp, before.salesClp),
          }
        : null,
      channels: channels ? channelShares(channels) : null,
    }
  }

  /** CSV de las ventas del período (D-14), solo con el Plan Emprendedor; queda en la auditoría. */
  async exportSales(actor: Actor, query: SalesReportQuery): Promise<SalesExport> {
    const { repo, store, range } = await this.context(actor, query, true)
    const rows = await repo.exportRows(store.id, range.start, range.end)
    const content = toCsv([
      CSV_HEADER,
      ...rows.map((row) => [
        row.orderCode,
        row.date,
        row.time,
        row.customerName,
        CHANNEL_LABELS[row.channel as keyof typeof CHANNEL_LABELS] ?? row.channel,
        STATUS_LABELS[row.status] ?? row.status,
        row.items,
        row.totalClp,
      ]),
    ])
    await recordAudit(this.deps.db, {
      action: 'report.export',
      entity: 'tienda',
      entityId: store.id,
      actorId: actor.userId,
      storeId: store.id,
      newValue: { report: 'sales', period: query.period, from: isoDate(range.from), to: isoDate(range.to), rows: rows.length },
      correlationId: actor.correlationId,
    })
    return { filename: csvFilename(store.slug, range.from, range.to), content }
  }

  /** Tienda, plan (D-08) y fechas del período en la hora de Chile. */
  private async context(actor: Actor, query: SalesReportQuery, exporting: boolean): Promise<Context> {
    const repo = new ReportsRepository(this.deps.db)
    const store = await repo.storeOf(actor.userId)
    if (!store) throw new HttpError(409, NO_STORE)
    if (!store.advancedReports && (exporting || query.period !== '7d')) throw new HttpError(403, ADVANCED_ONLY)

    const today = calendarDateIn(this.deps.clock(), STORE_TIME_ZONE)
    if (query.period !== 'custom') {
      const { from, to } = quickRange(query.period, today)
      return { repo, store, range: toRange(from, to) }
    }
    // El esquema ya exige fechas reales y ordenadas en un período personalizado.
    const from = parseIsoDate(query.from ?? '')
    const to = parseIsoDate(query.to ?? '')
    if (!from || !to) throw new HttpError(422, 'Revisa las fechas del período.')
    if (isAfter(to, today)) {
      throw new HttpError(422, 'Revisa las fechas del período.', [
        { path: 'to', message: 'La fecha de término no puede ser posterior a hoy.', code: 'custom' },
      ])
    }
    return { repo, store, range: toRange(from, to) }
  }
}
