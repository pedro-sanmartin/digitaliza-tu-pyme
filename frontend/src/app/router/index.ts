import { createRouter, createWebHistory, type RouteMeta, type RouteRecordRaw } from 'vue-router'
import { accountRoutes } from '@/features/account'
import { authRoutes } from '@/features/auth'
import { designSystemRoutes } from '@/features/design-system'
import { landingRoutes } from '@/features/landing'
import { legalRoutes } from '@/features/legal'
import { installRouteEffects, scrollBehavior } from './effects'
import { installGuards } from './guards'

/**
 * Pantallas privadas del emprendedor (decisión 4.a de 0C-2): exigen sesión con rol admin_tienda.
 * Cada ruta declara su layout y su título en `meta` (spec 0D-1); App.vue elige el layout.
 */
const storeOwner: RouteMeta = { requiresAuth: true, roles: ['admin_tienda'], layout: 'store' }

export const routes: RouteRecordRaw[] = [
  ...landingRoutes,
  ...legalRoutes,
  ...authRoutes,
  {
    path: '/onboarding',
    name: 'onboarding',
    component: () => import('@/views/OnboardingView.vue'),
    meta: { ...storeOwner, layout: 'focus', title: 'Configura tu tienda' },
  },
  {
    path: '/dashboard',
    name: 'dashboard',
    component: () => import('@/views/DashboardView.vue'),
    meta: { ...storeOwner, title: 'Inicio', home: true },
  },
  {
    path: '/productos',
    name: 'productos',
    component: () => import('@/views/ProductosView.vue'),
    meta: { ...storeOwner, title: 'Mis productos' },
  },
  {
    path: '/inventario',
    name: 'inventario',
    component: () => import('@/views/InventarioView.vue'),
    meta: { ...storeOwner, title: 'Inventario' },
  },
  { path: '/pedidos', name: 'pedidos', component: () => import('@/views/PedidosView.vue'), meta: { ...storeOwner, title: 'Pedidos' } },
  {
    path: '/reportes',
    name: 'reportes',
    component: () => import('@/views/ReportesView.vue'),
    meta: { ...storeOwner, title: 'Reportes' },
  },
  ...accountRoutes(storeOwner),
  // Catálogo de componentes: solo en desarrollo; el build de producción no lo incluye.
  ...(import.meta.env.DEV ? designSystemRoutes : []),
  // 404 propia (.cursorrules §4). Va al final: cualquier ruta que no exista.
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/views/NotFoundView.vue'),
    meta: { layout: 'public', title: 'Página no encontrada', loadSession: true },
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  // Atrás/adelante recupera la posición; un ancla (/#registro) baja hasta ella; el resto parte arriba.
  scrollBehavior(to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, behavior: scrollBehavior() }
    return { top: 0 }
  },
})

installGuards(router)
installRouteEffects(router)

export default router
