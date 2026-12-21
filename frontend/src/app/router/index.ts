import { createRouter, createWebHistory, type RouteMeta, type RouteRecordRaw } from 'vue-router'
import { accountRoutes } from '@/features/account'
import { authRoutes } from '@/features/auth'
import { catalogRoutes } from '@/features/catalog'
import { dashboardRoutes } from '@/features/dashboard'
import { designSystemRoutes } from '@/features/design-system'
import { inventoryRoutes } from '@/features/inventory'
import { landingRoutes } from '@/features/landing'
import { legalRoutes } from '@/features/legal'
import { onboardingRoutes } from '@/features/onboarding'
import { ordersRoutes } from '@/features/orders'
import { reportsRoutes } from '@/features/reports'
import { storefrontRoutes } from '@/features/storefront'
import { supportRoutes } from '@/features/support'
import { queryClient } from '../query'
import { installRouteEffects, scrollBehavior, waitForElement } from './effects'
import { installGuards } from './guards'

/**
 * Pantallas privadas del emprendedor (decisión 4.a de 0C-2): exigen sesión con rol admin_tienda.
 * Cada ruta declara su layout y su título en `meta` (spec 0D-1); App.vue elige el layout.
 * Sin tienda creada llevan al onboarding (`requiresStore`, decisión 2 de 1B-2).
 */
const storeOwner: RouteMeta = { requiresAuth: true, roles: ['admin_tienda'], layout: 'store', requiresStore: true }

export const routes: RouteRecordRaw[] = [
  ...landingRoutes,
  ...legalRoutes,
  // Vitrina pública de cada tienda (D-09, spec 3B-2): sin sesión.
  ...storefrontRoutes,
  ...authRoutes,
  ...onboardingRoutes(storeOwner),
  ...dashboardRoutes(storeOwner),
  ...catalogRoutes(storeOwner),
  ...inventoryRoutes(storeOwner),
  ...ordersRoutes(storeOwner),
  ...reportsRoutes(storeOwner),
  // Mi cuenta (datos y cerrar sesión) no depende de tener la tienda creada.
  ...accountRoutes({ ...storeOwner, requiresStore: false }),
  // Bandeja de soporte del equipo de la plataforma (spec 4D-1).
  ...supportRoutes({ requiresAuth: true, roles: ['admin_plataforma'], layout: 'admin' }),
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
  // Atrás/adelante recupera la posición; un ancla (/#registro) baja hasta ella, esperando a que la
  // pantalla la pinte (spec 4B-1); el resto parte arriba.
  async scrollBehavior(to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) {
      const el = await waitForElement(decodeURIComponent(to.hash.slice(1)))
      return el ? { el, behavior: scrollBehavior() } : { top: 0 }
    }
    return { top: 0 }
  },
})

installGuards(router, queryClient)
installRouteEffects(router)

export default router
