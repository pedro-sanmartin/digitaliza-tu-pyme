import { http, type DownloadedFile } from '@/app/http'

/** Contratos de `/api/v1/inventory` (spec 2B-1; Swagger en `/api/v1/docs/`). */

export const INVENTORY_FILTERS = ['todos', 'disponible', 'stock_bajo', 'agotado'] as const
export type InventoryFilter = (typeof INVENTORY_FILTERS)[number]

/** RB-03, calculado por la API. */
export type StockState = Exclude<InventoryFilter, 'todos'>

export interface InventoryItem {
  productId: string
  name: string
  sku: string | null
  imageUrl: string | null
  published: boolean
  stock: { current: number; minimum: number; status: StockState }
  updatedAt: string
}

export interface InventorySummary {
  total: number
  /** Productos con al menos 1 unidad (decisión 6 de 2B-1). */
  inStock: number
  normal: number
  lowStock: number
  outOfStock: number
}

export interface InventoryList {
  items: InventoryItem[]
  summary: InventorySummary
  pagination: { page: number; pageSize: number; total: number; totalPages: number }
}

export interface InventoryAlerts {
  lowStock: number
  outOfStock: number
  total: number
}

export type MovementType = 'entrada' | 'salida' | 'ajuste'

export interface InventoryMovement {
  id: string
  type: MovementType
  /** Con signo: positivo suma, negativo resta. */
  quantity: number
  reason: string | null
  createdAt: string
}

export interface InventoryMovements {
  item: InventoryItem
  movements: InventoryMovement[]
}

/** Parámetros de la lista, con los mismos nombres que la URL de la pantalla y la API. */
export interface InventoryParams {
  pagina: number
  buscar: string
  estado: InventoryFilter
}

/** Query string de la API: omite lo que tiene su valor por defecto. */
export function inventoryQuery(params: Partial<InventoryParams>): string {
  const query = new URLSearchParams()
  if (params.pagina !== undefined && params.pagina > 1) query.set('pagina', String(params.pagina))
  if (params.buscar) query.set('buscar', params.buscar)
  if (params.estado && params.estado !== 'todos') query.set('estado', params.estado)
  const text = query.toString()
  return text ? `?${text}` : ''
}

type ItemResponse = { item: InventoryItem }
const productPath = (productId: string) => `/inventory/${encodeURIComponent(productId)}`

export const inventoryApi = {
  list: (params: InventoryParams) => http.get<InventoryList>(`/inventory${inventoryQuery(params)}`),
  alerts: () => http.get<InventoryAlerts>('/inventory/alerts'),
  restock: (productId: string, quantity: number, reason: string | null) =>
    http.post<ItemResponse>(`${productPath(productId)}/restock`, { quantity, reason }).then(({ item }) => item),
  adjust: (productId: string, stock: number, reason: string) =>
    http.post<ItemResponse>(`${productPath(productId)}/adjust`, { stock, reason }).then(({ item }) => item),
  setMinimum: (productId: string, minimumStock: number) =>
    http.patch<ItemResponse>(productPath(productId), { minimumStock }).then(({ item }) => item),
  movements: (productId: string) => http.get<InventoryMovements>(`${productPath(productId)}/movements`),
  /** CSV del filtro actual (sin paginar), con el token de la sesión. */
  exportCsv: (params: Pick<InventoryParams, 'buscar' | 'estado'>): Promise<DownloadedFile> =>
    http.download(`/inventory/export${inventoryQuery(params)}`),
}
