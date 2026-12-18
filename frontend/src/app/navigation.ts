import { ChartColumn, CircleUserRound, House, Package, ReceiptText, Warehouse } from '@lucide/vue'
import type { NavItem } from '@/shared/ui'

/** Secciones de la tienda (spec 0D-1). Las rutas se nombran en `app/router`. */
export const STORE_HOME = { name: 'dashboard' } as const

/** Texto del header en Inicio hasta que el onboarding guarde el nombre de la tienda (decisión 4.a). */
export const STORE_BRAND_PLACEHOLDER = 'Mi tienda'

const inicio: NavItem = { label: 'Inicio', icon: House, to: STORE_HOME }
/** El formulario del producto (2A-2) también marca la sección Productos. */
const PRODUCT_ROUTES = ['productos', 'producto-nuevo', 'producto-editar'] as const
const productos: NavItem = { label: 'Productos', icon: Package, to: { name: 'productos' }, activeOn: PRODUCT_ROUTES }
const inventario: NavItem = { label: 'Inventario', icon: Warehouse, to: { name: 'inventario' } }
const pedidos: NavItem = { label: 'Pedidos', icon: ReceiptText, to: { name: 'pedidos' } }
const reportes: NavItem = { label: 'Reportes', icon: ChartColumn, to: { name: 'reportes' } }
const cuenta: NavItem = { label: 'Mi cuenta', icon: CircleUserRound, to: { name: 'cuenta' } }

/** Barra inferior en móvil (decisión 2.a): Inventario cuelga de Productos y Reportes de Inicio. */
export const MOBILE_NAV: NavItem[] = [
  { ...inicio, activeOn: ['dashboard', 'reportes'] },
  { ...productos, activeOn: [...PRODUCT_ROUTES, 'inventario'] },
  pedidos,
  cuenta,
]

/** Barra lateral desde md (decisión 1.a): todas las secciones, Mi cuenta al final. */
export const DESKTOP_NAV: NavItem[] = [inicio, productos, inventario, pedidos, reportes]
export const DESKTOP_FOOTER_NAV: NavItem[] = [cuenta]
