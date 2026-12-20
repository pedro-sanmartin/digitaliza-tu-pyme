import { http } from '@/app/http'
import type { OrderStatus } from '@/shared/ui'

/** Contratos de `/api/v1/orders` (spec 3A-1; Swagger en `/api/v1/docs/`). */

export const ORDER_FILTERS = ['todos', 'nuevo', 'en_preparacion', 'despachado', 'entregado', 'cancelado'] as const
export type OrderFilter = (typeof ORDER_FILTERS)[number]

/** Estados a los que se llega con `PATCH /orders/{id}/status`. */
export type TargetStatus = 'en_preparacion' | 'despachado' | 'entregado' | 'cancelado'
export type OrderChannel = 'web' | 'whatsapp' | 'tienda_fisica'
export type ManualChannel = Exclude<OrderChannel, 'web'>

export interface OrderLinePreview {
  name: string
  quantity: number
}

export interface OrderListItem {
  id: string
  orderCode: string
  customerName: string
  channel: OrderChannel
  totalClp: number
  status: OrderStatus
  createdAt: string
  /** De mayor a menor subtotal. */
  lines: OrderLinePreview[]
}

export interface OrderSummary {
  total: number
  nuevo: number
  en_preparacion: number
  despachado: number
  entregado: number
  cancelado: number
  /** Entregados hoy, en la hora de Chile. */
  deliveredToday: number
}

export interface OrderList {
  items: OrderListItem[]
  summary: OrderSummary
  pagination: { page: number; pageSize: number; total: number; totalPages: number }
}

export interface OrderDetail {
  id: string
  orderCode: string
  status: OrderStatus
  channel: OrderChannel
  customer: { name: string; phone: string | null; email: string | null }
  subtotalClp: number
  totalClp: number
  createdAt: string
  deliveredAt: string | null
  lines: { productId: string; name: string; quantity: number; unitPriceClp: number; subtotalClp: number }[]
  /** Estados a los que puede pasar ahora (RB-04). */
  transitions: TargetStatus[]
}

/** Parámetros de la lista, con los mismos nombres que la URL de la pantalla y la API. */
export interface OrderParams {
  pagina: number
  buscar: string
  estado: OrderFilter
}

export interface NewOrderInput {
  customerName: string
  customerPhone: string
  customerEmail: string
  channel: ManualChannel
  items: { productId: string; quantity: number }[]
}

/** Query string de la API: omite lo que tiene su valor por defecto. */
export function ordersQuery(params: OrderParams): string {
  const query = new URLSearchParams()
  if (params.pagina > 1) query.set('pagina', String(params.pagina))
  if (params.buscar) query.set('buscar', params.buscar)
  if (params.estado !== 'todos') query.set('estado', params.estado)
  const text = query.toString()
  return text ? `?${text}` : ''
}

type OrderResponse = { order: OrderDetail }
const orderPath = (id: string) => `/orders/${encodeURIComponent(id)}`

export const ordersApi = {
  list: (params: OrderParams) => http.get<OrderList>(`/orders${ordersQuery(params)}`),
  get: (id: string) => http.get<OrderResponse>(orderPath(id)).then(({ order }) => order),
  changeStatus: (id: string, status: TargetStatus, reason: string | null = null) =>
    http
      .patch<OrderResponse>(`${orderPath(id)}/status`, reason === null ? { status } : { status, reason })
      .then(({ order }) => order),
  create: (input: NewOrderInput) => http.post<OrderResponse>('/orders', input).then(({ order }) => order),
}
