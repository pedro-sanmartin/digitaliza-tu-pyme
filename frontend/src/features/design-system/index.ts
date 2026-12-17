import type { RouteRecordRaw } from 'vue-router'

/** Rutas del catálogo del sistema de diseño. Solo se registran en desarrollo (spec 0A-1, criterio 4). */
export const designSystemRoutes: RouteRecordRaw[] = [
  {
    path: '/design-system',
    name: 'design-system',
    component: () => import('./pages/DesignSystemPage.vue'),
    meta: { title: 'Sistema de diseño' },
  },
]
