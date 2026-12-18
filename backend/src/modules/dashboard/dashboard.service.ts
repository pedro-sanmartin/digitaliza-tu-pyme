import type { PrismaClient } from '../../generated/prisma/client.js'
import type { Actor } from '../../shared/auth/actor.js'
import type { Clock } from '../../shared/clock.js'
import { HttpError } from '../../shared/http/problem.js'
import { InventoryRepository } from '../inventory/inventory.repository.js'
import { ProductsRepository } from '../products/products.repository.js'
import { DashboardRepository, type RecentOrderRow } from './dashboard.repository.js'
import { changePercent, salesWindows } from './dashboard.rules.js'
import type { DashboardDto, DashboardOrderDto } from './dashboard.schemas.js'

/** Resumen del negocio para el dashboard (spec 2C-1). Solo lectura: no audita. */

const NO_STORE = 'Crea tu tienda antes de ver el resumen.'

function toOrder(row: RecentOrderRow): DashboardOrderDto {
  return {
    id: row.id,
    orderCode: row.orderCode,
    customerName: row.customerName,
    totalClp: row.totalClp,
    status: row.status as DashboardOrderDto['status'],
    createdAt: row.createdAt.toISOString(),
    itemCount: row.itemCount,
    firstItem:
      row.firstItemName !== null && row.firstItemQuantity !== null
        ? { name: row.firstItemName, quantity: row.firstItemQuantity }
        : null,
  }
}

export interface DashboardServiceDeps {
  db: PrismaClient
  clock: Clock
}

export class DashboardService {
  constructor(private readonly deps: DashboardServiceDeps) {}

  async summary(actor: Actor): Promise<DashboardDto> {
    const { db } = this.deps
    const products = new ProductsRepository(db)
    const store = await products.storeOfUser(actor.userId)
    if (!store) throw new HttpError(409, NO_STORE)

    const windows = salesWindows(this.deps.clock())
    const repo = new DashboardRepository(db)
    const untilNow = new Date(windows.now.getTime() + 1) // incluye un pedido creado en este mismo milisegundo
    const [todayClp, comparisonClp, pendingOrders, used, alerts, days, recent] = await Promise.all([
      repo.salesBetween(store.id, windows.todayStart, untilNow),
      repo.salesBetween(store.id, windows.comparisonStart, windows.comparisonEnd),
      repo.countPending(store.id),
      products.countProducts(store.id),
      new InventoryRepository(db).summary(store.id),
      repo.salesByDay(store.id, windows.weekStart, untilNow),
      repo.recentOrders(store.id),
    ])

    const byDay = new Map(days.map((day) => [day.date, day]))
    return {
      sales: { todayClp, comparisonClp, changePercent: changePercent(todayClp, comparisonClp) },
      pendingOrders,
      products: { used, limit: store.productLimit, planName: store.planName },
      stockAlerts: {
        lowStock: alerts.lowStock,
        outOfStock: alerts.outOfStock,
        total: alerts.lowStock + alerts.outOfStock,
      },
      week: windows.weekDays.map((date) => ({
        date,
        totalClp: byDay.get(date)?.totalClp ?? 0,
        orders: byDay.get(date)?.orders ?? 0,
      })),
      recentOrders: recent.map(toOrder),
    }
  }
}
