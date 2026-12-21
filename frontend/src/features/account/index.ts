import type { RouteMeta, RouteRecordRaw } from 'vue-router'

/**
 * Mi cuenta (decisión 3.a de 0D-1): nombre, correo, "Mi plan" (4A-1) con el pago por WebPay (4B-1) y cerrar
 * sesión; 4D-1 la completa.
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
