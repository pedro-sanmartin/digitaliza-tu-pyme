import type { RouteMeta, RouteRecordRaw } from 'vue-router'

/**
 * Mi cuenta (decisión 3.a de 0D-1): tus datos y tu tienda editables, "Mi plan" (4A-1) con sus pagos (4B-1, 4C-1),
 * soporte, privacidad y datos (4D-1) y cerrar sesión.
 * El router entrega el `meta` de las pantallas de la tienda (sesión, rol y layout).
 */
export const accountRoutes = (storeMeta: RouteMeta): RouteRecordRaw[] => [
  {
    path: '/cuenta',
    name: 'cuenta',
    component: () => import('./pages/AccountPage.vue'),
    meta: { ...storeMeta, title: 'Mi cuenta' },
  },
]
