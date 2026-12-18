import { http } from '@/app/http'
import type { OrderStatus } from '@/shared/ui'

/** Contrato de `GET /api/v1/dashboard` (spec 2C-1; Swagger en `/api/v1/docs/`). */

export interface DashboardDay {
  /** `AAAA-MM-DD` en la hora de Chile. */
  date: string
  totalClp: number
  orders: number
}

export interface DashboardOrder {
  id: string
  orderCode: string
  customerName: string
  totalClp: number
  status: OrderStatus
  createdAt: string
  /** Productos distintos del pedido. */
  itemCount: number
  /** El producto de mayor subtotal. */
  firstItem: { name: string; quantity: number } | null
}

export interface Dashboard {
  sales: { todayClp: number; comparisonClp: number; changePercent: number | null }
  pendingOrders: number
  products: { used: number; limit: number | null; planName: string }
  stockAlerts: { lowStock: number; outOfStock: number; total: number }
  /** Últimos 7 días con hoy incluido, del más antiguo al más nuevo. */
  week: DashboardDay[]
  recentOrders: DashboardOrder[]
}

export const dashboardApi = {
  get: () => http.get<Dashboard>('/dashboard'),
}
