import { http } from '@/app/http'

/** Contratos de `/api/v1/products`, `/categories` y `/uploads` (spec 2A-1; Swagger en `/api/v1/docs/`). */

export const PRODUCT_FILTERS = ['todos', 'disponible', 'stock_bajo', 'agotado', 'mas_vendidos'] as const
export type ProductFilter = (typeof PRODUCT_FILTERS)[number]

/** RB-03, calculado por la API. */
export type StockState = 'disponible' | 'stock_bajo' | 'agotado'

export interface CategoryRef {
  id: number
  name: string
}

export interface ProductListItem {
  id: string
  name: string
  sku: string | null
  priceClp: number
  imageUrl: string | null
  published: boolean
  category: CategoryRef | null
  stock: { current: number; minimum: number; status: StockState }
  soldLast30Days: number
}

export interface Product extends ProductListItem {
  categoryId: number | null
  description: string | null
  hasSales: boolean
  createdAt: string
  updatedAt: string
}

export interface ProductList {
  items: ProductListItem[]
  pagination: { page: number; pageSize: number; total: number; totalPages: number }
  usage: { used: number; limit: number | null; planName: string }
}

/** Parámetros de la lista, con los mismos nombres que la URL de la pantalla y la API. */
export interface ListParams {
  pagina: number
  buscar: string
  filtro: ProductFilter
  /** Id de la categoría, `sin` o vacío (todas). */
  categoria: string
}

export interface Category extends CategoryRef {
  productCount: number
}

export interface ProductInput {
  name: string
  description: string | null
  priceClp: number
  sku: string | null
  categoryId: number | null
  imageUrl: string | null
  published: boolean
}

export interface NewProductInput extends ProductInput {
  stock: number
  minimumStock: number
}

export interface UploadSignature {
  cloudName: string
  apiKey: string
  timestamp: number
  signature: string
  folder: string
  allowedFormats: string
  maxBytes: number
  uploadUrl: string
}

/** Query string de la API: omite lo que tiene su valor por defecto. */
export function listQuery(params: ListParams): string {
  const query = new URLSearchParams()
  if (params.pagina > 1) query.set('pagina', String(params.pagina))
  if (params.buscar) query.set('buscar', params.buscar)
  if (params.filtro !== 'todos') query.set('filtro', params.filtro)
  if (params.categoria) query.set('categoria', params.categoria)
  const text = query.toString()
  return text ? `?${text}` : ''
}

type ProductResponse = { product: Product }
type CategoryResponse = { category: Category }

export const catalogApi = {
  list: (params: ListParams) => http.get<ProductList>(`/products${listQuery(params)}`),
  get: (id: string) => http.get<ProductResponse>(`/products/${encodeURIComponent(id)}`).then(({ product }) => product),
  create: (input: NewProductInput) => http.post<ProductResponse>('/products', input).then(({ product }) => product),
  update: (id: string, changes: Partial<ProductInput>) =>
    http.patch<ProductResponse>(`/products/${encodeURIComponent(id)}`, changes).then(({ product }) => product),
  remove: (id: string) => http.request<undefined>('DELETE', `/products/${encodeURIComponent(id)}`),

  categories: () => http.get<{ items: Category[] }>('/categories').then(({ items }) => items),
  createCategory: (name: string) =>
    http.post<CategoryResponse>('/categories', { name }).then(({ category }) => category),
  renameCategory: (id: number, name: string) =>
    http.patch<CategoryResponse>(`/categories/${id}`, { name }).then(({ category }) => category),
  removeCategory: (id: number) => http.request<undefined>('DELETE', `/categories/${id}`),

  uploadSignature: () => http.post<UploadSignature>('/uploads/signature'),
}
