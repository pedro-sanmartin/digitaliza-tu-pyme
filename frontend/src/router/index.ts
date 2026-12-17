import { createRouter, createWebHistory } from 'vue-router'
import { designSystemRoutes } from '@/features/design-system'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'landing', component: () => import('@/views/LandingView.vue') },
    { path: '/onboarding', name: 'onboarding', component: () => import('@/views/OnboardingView.vue') },
    { path: '/dashboard', name: 'dashboard', component: () => import('@/views/DashboardView.vue') },
    { path: '/productos', name: 'productos', component: () => import('@/views/ProductosView.vue') },
    { path: '/inventario', name: 'inventario', component: () => import('@/views/InventarioView.vue') },
    { path: '/pedidos', name: 'pedidos', component: () => import('@/views/PedidosView.vue') },
    { path: '/reportes', name: 'reportes', component: () => import('@/views/ReportesView.vue') },
    // Catálogo de componentes: solo en desarrollo; el build de producción no lo incluye.
    ...(import.meta.env.DEV ? designSystemRoutes : []),
  ],
})

export default router
