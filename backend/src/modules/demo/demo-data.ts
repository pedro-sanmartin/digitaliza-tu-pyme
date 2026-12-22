/**
 * Datos fijos de la demo "Panadería Doña Rosa" (D-04, spec 0E-1). Nombres y correos ficticios;
 * el dominio `.example` está reservado (RFC 2606) y no recibe correos.
 */

export { STORE_TIME_ZONE as DEMO_TIME_ZONE } from '../../shared/zoned-time.js'

export const DEMO_USER = {
  name: 'María González',
  email: 'maria@donarosa.example',
} as const

/**
 * WhatsApp de la tienda demo (spec 3B-2, decisión 5): celular ficticio para que "Avisar a la tienda por
 * WhatsApp" funcione en la vitrina. `9 0000 0000` no está asignado a nadie.
 */
export const DEMO_WHATSAPP = '+56900000000'

/** Contraseña de demo (decisión 1.a): solo para entornos locales o de demostración. `DEMO_PASSWORD` la reemplaza. */
export const DEFAULT_DEMO_PASSWORD = 'Marraquetas recién salidas 2026'

/**
 * Cuenta del equipo de soporte de la demo (spec 4D-1, decisión 2): rol `admin_plataforma`, entra a la
 * bandeja `/admin/soporte`. `SUPPORT_PASSWORD` reemplaza la contraseña.
 */
export const DEMO_SUPPORT_USER = {
  name: 'Equipo de soporte',
  email: 'soporte@digitalizatupyme.example',
} as const
export const DEFAULT_SUPPORT_PASSWORD = 'Bandeja de soporte demo 2026'

/** Tickets de ejemplo de la tienda demo: uno abierto y uno resuelto con su respuesta. */
export const DEMO_TICKETS = [
  {
    subject: '¿Cómo cambio el color de mi vitrina?',
    category: 'cuenta',
    description: 'Quiero que la vitrina use los colores de la panadería. ¿Dónde se cambian después del onboarding?',
    status: 'abierto',
    reply: null,
    daysAgo: 1,
  },
  {
    subject: 'No veo el pedido de ayer en el reporte',
    category: 'pedidos',
    description: 'Un pedido por WhatsApp de ayer no aparece en el reporte de 7 días. ¿Puede ser porque sigue en preparación?',
    status: 'resuelto',
    reply: 'Hola María: los reportes cuentan los pedidos que no están cancelados, según su fecha de creación. Si sigue sin aparecer, escríbenos con el código del pedido.',
    daysAgo: 6,
  },
] as const

export const DEMO_STORE = {
  name: 'Panadería Doña Rosa',
  slug: 'panaderia-dona-rosa',
  // Código de rubro del onboarding (spec 1B-1): "Panadería y pastelería".
  category: 'panaderia',
  paymentMethods: ['efectivo', 'transferencia'],
  description: 'Pan amasado, marraquetas y pasteles hechos cada mañana en el barrio.',
  // Ilustraciones propias servidas por el frontend (spec 5A-2, ajuste 3): la demo no depende de Cloudinary.
  logoUrl: '/demo/tiendas/panaderia-dona-rosa.svg',
  // Plan Emprendedor (spec 3C-1, decisión 3): la demo muestra los reportes completos.
  planCode: 'emprendedor',
} as const

export const DEMO_CATEGORIES = ['Panes', 'Pastelería', 'Empanadas y frituras'] as const
type CategoryName = (typeof DEMO_CATEGORIES)[number]

export type ProductKey = 'marraqueta' | 'hallulla' | 'pan_amasado' | 'torta_chocolate' | 'empanada_pino' | 'sopaipillas'

export interface DemoProduct {
  key: ProductKey
  sku: string
  name: string
  category: CategoryName
  priceClp: number
  stock: number
  minimumStock: number
  description: string
  /** Ilustración propia en `frontend/public/demo/productos/` (spec 5A-2, ajuste 3). */
  imageUrl: string
}

/** Los 6 productos de los mockups con su precio (P4) y stock / mínimo (D-04). */
export const DEMO_PRODUCTS: readonly DemoProduct[] = [
  { key: 'marraqueta', sku: 'PAN-001', name: 'Marraqueta', category: 'Panes', priceClp: 1_500, stock: 45, minimumStock: 20, description: 'Crujiente por fuera y suave por dentro.', imageUrl: '/demo/productos/marraqueta.svg' },
  { key: 'hallulla', sku: 'PAN-002', name: 'Hallulla', category: 'Panes', priceClp: 1_200, stock: 38, minimumStock: 15, description: 'Hallulla tradicional de horno.', imageUrl: '/demo/productos/hallulla.svg' },
  { key: 'pan_amasado', sku: 'PAN-003', name: 'Pan amasado', category: 'Panes', priceClp: 1_800, stock: 22, minimumStock: 10, description: 'Amasado a mano, receta de la casa.', imageUrl: '/demo/productos/pan-amasado.svg' },
  { key: 'torta_chocolate', sku: 'PAS-001', name: 'Torta de chocolate', category: 'Pastelería', priceClp: 12_000, stock: 3, minimumStock: 5, description: 'Torta de bizcocho de chocolate para 10 personas.', imageUrl: '/demo/productos/torta-chocolate.svg' },
  { key: 'empanada_pino', sku: 'EMP-001', name: 'Empanada de pino', category: 'Empanadas y frituras', priceClp: 2_200, stock: 18, minimumStock: 10, description: 'Empanada de horno con pino de carne.', imageUrl: '/demo/productos/empanada-pino.svg' },
  { key: 'sopaipillas', sku: 'FRI-001', name: 'Sopaipillas', category: 'Empanadas y frituras', priceClp: 350, stock: 0, minimumStock: 20, description: 'Sopaipillas pasadas o solas.', imageUrl: '/demo/productos/sopaipillas.svg' },
]

export const PRICE_BY_KEY: Readonly<Record<ProductKey, number>> = Object.fromEntries(
  DEMO_PRODUCTS.map((product) => [product.key, product.priceClp]),
) as Record<ProductKey, number>

export type OrderStatus = 'nuevo' | 'en_preparacion' | 'despachado' | 'entregado'
export type Channel = 'tienda_fisica' | 'web' | 'whatsapp'

export interface DemoOrderItem {
  product: ProductKey
  quantity: number
}

export interface ActiveOrder {
  customer: string
  status: OrderStatus
  channel: Channel
  items: DemoOrderItem[]
}

/** Pedidos activos de P6, en orden de llegada (decisión 5.a: totales calculados desde los precios). */
export const ACTIVE_ORDERS: readonly ActiveOrder[] = [
  { customer: 'María Torres', status: 'entregado', channel: 'tienda_fisica', items: [{ product: 'pan_amasado', quantity: 1 }, { product: 'marraqueta', quantity: 2 }] },
  { customer: 'Pedro González', status: 'en_preparacion', channel: 'whatsapp', items: [{ product: 'sopaipillas', quantity: 20 }] },
  { customer: 'Carmen Silva', status: 'nuevo', channel: 'web', items: [{ product: 'hallulla', quantity: 10 }, { product: 'empanada_pino', quantity: 5 }] },
  { customer: 'Luis Rojas', status: 'despachado', channel: 'web', items: [{ product: 'pan_amasado', quantity: 3 }] },
  { customer: 'Ana Muñoz', status: 'en_preparacion', channel: 'whatsapp', items: [{ product: 'torta_chocolate', quantity: 1 }] },
  { customer: 'Juan Pérez', status: 'nuevo', channel: 'web', items: [{ product: 'marraqueta', quantity: 2 }] },
]

/** Ventas diarias de los últimos 7 días (P7), del más antiguo a hoy. Suman $285.000. */
export const LAST_WEEK_DAILY_TOTALS = [32_000, 36_000, 34_000, 39_000, 49_000, 50_000, 45_000] as const

/** Semana anterior: suma $241.500, para una variación de ~ +18 % (P7). */
export const PREVIOUS_WEEK_DAILY_TOTALS = [33_000, 34_500, 32_500, 35_000, 37_500, 36_000, 33_000] as const

export const HISTORY_WEEKS = 8
export const DAILY_TOTAL_MIN = 32_000
export const DAILY_TOTAL_MAX = 50_000

/** Clientes del historial (nombres comunes, ficticios). */
export const HISTORY_CUSTOMERS = [
  'Camila Rojas', 'Javiera Soto', 'Diego Muñoz', 'Sofía Díaz', 'Matías Contreras', 'Valentina Silva',
  'Benjamín Morales', 'Francisca Reyes', 'Tomás Fuentes', 'Catalina Castro', 'Joaquín Espinoza', 'Isidora Vargas',
  'Felipe Navarro', 'Antonia Herrera', 'Vicente Pizarro', 'Martina Araya', 'Lucas Sepúlveda', 'Florencia Gómez',
] as const

export const orderTotal = (items: readonly DemoOrderItem[]): number =>
  items.reduce((sum, item) => sum + PRICE_BY_KEY[item.product] * item.quantity, 0)
