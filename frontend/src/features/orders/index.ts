import type { RouteMeta, RouteRecordRaw } from 'vue-router'

/** Pedidos (spec 3A-2): pantalla P6, con el detalle en un diálogo (`?pedido=`), y "Nuevo pedido". */
export const ordersRoutes = (storeMeta: RouteMeta): RouteRecordRaw[] => [
  {
    path: '/pedidos',
    name: 'pedidos',
    component: () => import('./pages/OrdersPage.vue'),
    meta: { ...storeMeta, title: 'Pedidos' },
  },
  {
    path: '/pedidos/nuevo',
    name: 'pedido-nuevo',
    component: () => import('./pages/NewOrderPage.vue'),
    meta: { ...storeMeta, title: 'Nuevo pedido' },
  },
]
