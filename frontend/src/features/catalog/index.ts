import type { RouteMeta, RouteRecordRaw } from 'vue-router'

/** El aviso de "Mejorar plan" también se abre desde el dashboard (spec 2C-1). */
export { default as UpgradeDialog } from './components/UpgradeDialog.vue'

/** "Nuevo pedido" busca productos con precio y stock en la lista del catálogo (spec 3A-2). */
export { useProductList } from './queries'
export type { ProductListItem } from './api/catalog.api'

/**
 * Catálogo de productos (spec 2A-2): lista P4 y formulario en su propia página (decisión 1).
 * El router entrega el `meta` de las pantallas de la tienda (sesión, rol, layout y tienda creada).
 */
export const catalogRoutes = (storeMeta: RouteMeta): RouteRecordRaw[] => [
  {
    path: '/productos',
    name: 'productos',
    component: () => import('./pages/CatalogPage.vue'),
    meta: { ...storeMeta, title: 'Mis productos' },
  },
  {
    path: '/productos/nuevo',
    name: 'producto-nuevo',
    component: () => import('./pages/ProductFormPage.vue'),
    meta: { ...storeMeta, title: 'Nuevo producto' },
  },
  {
    // Solo ids UUID: cualquier otra dirección bajo /productos es la 404 de la app (spec 0D-1).
    path: '/productos/:id([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})',
    name: 'producto-editar',
    component: () => import('./pages/ProductFormPage.vue'),
    meta: { ...storeMeta, title: 'Editar producto' },
  },
]
