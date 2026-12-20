import type { RouteMeta, RouteRecordRaw } from 'vue-router'

/** Reportes de ventas (spec 3C-2): pantalla P7 sobre la API de 3C-1. El período va en la URL (`?periodo=`). */
export const reportsRoutes = (storeMeta: RouteMeta): RouteRecordRaw[] => [
  {
    path: '/reportes',
    name: 'reportes',
    component: () => import('./pages/ReportsPage.vue'),
    meta: { ...storeMeta, title: 'Reportes' },
  },
]
