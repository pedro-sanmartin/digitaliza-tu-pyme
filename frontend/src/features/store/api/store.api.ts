import { ApiError, http } from '@/app/http'

/** Contratos de `/api/v1/stores` y `/api/v1/products` (spec 1B-1; Swagger en `/api/v1/docs/`). */

export const STORE_CATEGORIES = {
  panaderia: 'Panadería y pastelería',
  alimentos: 'Alimentos y abarrotes',
  ropa: 'Ropa y accesorios',
  artesania: 'Artesanía y regalos',
  belleza: 'Belleza y cuidado personal',
  servicios: 'Servicios locales',
  otro: 'Otro rubro',
} as const
export type StoreCategory = keyof typeof STORE_CATEGORIES

export const PAYMENT_METHODS = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  a_coordinar: 'A coordinar por WhatsApp',
} as const
export type PaymentMethod = keyof typeof PAYMENT_METHODS

export type OnboardingStatus = 'paso_1' | 'paso_2' | 'paso_3' | 'paso_4' | 'completo'
export type OnboardingStep = 1 | 2 | 3 | 4

export interface Store {
  id: string
  name: string
  slug: string
  category: { code: StoreCategory; label: string } | null
  whatsapp: string | null
  primaryColor: string | null
  secondaryColor: string | null
  paymentMethods: PaymentMethod[]
  plan: { code: string; name: string; productLimit: number | null }
  products: { total: number; published: number }
  onboardingStatus: OnboardingStatus
  /** Paso pendiente (1–4) o `null` si el onboarding está completo. */
  onboardingStep: OnboardingStep | null
  /** D-22: onboarding completo y al menos 1 producto publicado. */
  activated: boolean
}

export interface IdentityInput {
  name: string
  category: StoreCategory
  whatsapp: string
  complete: boolean
}

export interface ColorsInput {
  primaryColor?: string | null
  secondaryColor?: string | null
  complete: boolean
}

export interface PaymentsInput {
  paymentMethods: PaymentMethod[]
  complete: boolean
}

/** Editar la tienda desde `/cuenta` (spec 4D-1): las validaciones del onboarding; el slug no cambia (RB-06). */
export interface UpdateStoreInput {
  name: string
  category: StoreCategory
  whatsapp: string
  paymentMethods: PaymentMethod[]
}

export interface NewProductInput {
  name: string
  priceClp: number
  stock: number
  published: boolean
}

export interface Product {
  id: string
  name: string
  priceClp: number
  published: boolean
  stock: { current: number; minimum: number }
}

type StoreResponse = { store: Store }
const unwrap = ({ store }: StoreResponse): Store => store

export const storeApi = {
  /** La tienda de la sesión; `null` si todavía no la crea (la API responde 404, decisión 1 de 1B-1). */
  async mine(): Promise<Store | null> {
    try {
      return unwrap(await http.get<StoreResponse>('/stores/me'))
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null
      throw error
    }
  },
  create: (input: IdentityInput) => http.post<StoreResponse>('/stores', input).then(unwrap),
  saveIdentity: (input: IdentityInput) => http.patch<StoreResponse>('/stores/me/onboarding/1', input).then(unwrap),
  saveColors: (input: ColorsInput) => http.patch<StoreResponse>('/stores/me/onboarding/2', input).then(unwrap),
  saveProductsStep: (complete: boolean) =>
    http.patch<StoreResponse>('/stores/me/onboarding/3', { complete }).then(unwrap),
  savePayments: (input: PaymentsInput) => http.patch<StoreResponse>('/stores/me/onboarding/4', input).then(unwrap),
  update: (input: UpdateStoreInput) => http.patch<StoreResponse>('/stores/me', input).then(unwrap),
  createProduct: (input: NewProductInput) =>
    http.post<{ product: Product }>('/products', input).then(({ product }) => product),
}
