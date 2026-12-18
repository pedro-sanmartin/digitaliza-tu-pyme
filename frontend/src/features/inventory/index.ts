import type { RouteMeta, RouteRecordRaw } from 'vue-router'

/** Inventario (spec 2B-2): pantalla P5 y campana de alertas del header de la tienda. */
export { default as InventoryBell } from './components/InventoryBell.vue'

export const inventoryRoutes = (storeMeta: RouteMeta): RouteRecordRaw[] => [
  {
    path: '/inventario',
    name: 'inventario',
    component: () => import('./pages/InventoryPage.vue'),
    meta: { ...storeMeta, title: 'Inventario' },
  },
]
