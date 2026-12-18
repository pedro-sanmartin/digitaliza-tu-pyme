import type { RouteMeta, RouteRecordRaw } from 'vue-router'

/** Dashboard principal (spec 2C-1): pantalla P3, la de Inicio. */
export { DASHBOARD_KEY } from './queries'

export const dashboardRoutes = (storeMeta: RouteMeta): RouteRecordRaw[] => [
  {
    path: '/dashboard',
    name: 'dashboard',
    component: () => import('./pages/DashboardPage.vue'),
    meta: { ...storeMeta, title: 'Inicio', home: true },
  },
]
