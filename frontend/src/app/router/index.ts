import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { authRoutes } from '@/features/auth'
import { designSystemRoutes } from '@/features/design-system'
import { installGuards } from './guards'

/** Pantallas privadas del emprendedor (decisión 4.a de 0C-2): exigen sesión con rol admin_tienda. */
const storeOwner = { requiresAuth: true, roles: ['admin_tienda' as const] }

export const routes: RouteRecordRaw[] = [
  { path: '/', name: 'landing', component: () => import('@/views/LandingView.vue') },
  ...authRoutes,
  { path: '/onboarding', name: 'onboarding', component: () => import('@/views/OnboardingView.vue'), meta: storeOwner },
  { path: '/dashboard', name: 'dashboard', component: () => import('@/views/DashboardView.vue'), meta: storeOwner },
  { path: '/productos', name: 'productos', component: () => import('@/views/ProductosView.vue'), meta: storeOwner },
  { path: '/inventario', name: 'inventario', component: () => import('@/views/InventarioView.vue'), meta: storeOwner },
  { path: '/pedidos', name: 'pedidos', component: () => import('@/views/PedidosView.vue'), meta: storeOwner },
  { path: '/reportes', name: 'reportes', component: () => import('@/views/ReportesView.vue'), meta: storeOwner },
  // Catálogo de componentes: solo en desarrollo; el build de producción no lo incluye.
  ...(import.meta.env.DEV ? designSystemRoutes : []),
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

installGuards(router)

export default router
