import { http } from '@/app/http'
import type { PaymentMethod, StoreCategory } from '@/features/store'

/**
 * Contratos públicos de `/api/v1/storefront` (spec 3B-1; Swagger en `/api/v1/docs/`). Van siempre sin
 * token (`auth: false`): la vitrina es anónima aunque el visitante tenga sesión (D-09).
 */

export interface PublicStore {
  name: string
  slug: string
  category: { code: StoreCategory; label: string } | null
  description: string | null
  logoUrl: string | null
  primaryColor: string | null
  secondaryColor: string | null
  /** `+569XXXXXXXX` o `null` si la tienda no tiene número. */
  whatsapp: string | null
  paymentMethods: PaymentMethod[]
}

export interface StorefrontProduct {
  id: string
  name: string
  description: string | null
  priceClp: number
  imageUrl: string | null
  categoryId: number | null
  /** Hay stock; un agotado se muestra pero no se puede pedir. */
  available: boolean
}

export interface Storefront {
  store: PublicStore
  categories: { id: number; name: string }[]
  products: StorefrontProduct[]
}

export interface StorefrontOrderInput {
  customerName: string
  customerPhone: string
  customerEmail: string
  items: { productId: string; quantity: number }[]
  /** Campo trampa (spec 3B-1, decisión 4): la persona nunca lo ve; va vacío. */
  website: string
}

export interface PlacedStorefrontOrder {
  order: {
    orderCode: string
    createdAt: string
    customerName: string
    lines: { name: string; quantity: number; unitPriceClp: number; subtotalClp: number }[]
    totalClp: number
  }
  store: Pick<PublicStore, 'name' | 'slug' | 'whatsapp' | 'paymentMethods'>
}

const publicPath = (slug: string) => `/storefront/${encodeURIComponent(slug)}`

export const storefrontApi = {
  get: (slug: string) => http.get<Storefront>(publicPath(slug), { auth: false }),
  order: (slug: string, input: StorefrontOrderInput) =>
    http.post<PlacedStorefrontOrder>(`${publicPath(slug)}/orders`, input, { auth: false }),
}
