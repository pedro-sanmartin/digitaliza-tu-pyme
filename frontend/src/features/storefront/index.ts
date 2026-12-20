import type { RouteRecordRaw } from 'vue-router'

/**
 * Vitrina pública (spec 3B-2, D-09): `/t/:slug`, sin sesión y sin los layouts de la app (arma su propio
 * marco). La página pone el nombre de la tienda en el título de la pestaña al cargar.
 */
export const storefrontRoutes: RouteRecordRaw[] = [
  {
    path: '/t/:slug',
    name: 'vitrina',
    component: () => import('./pages/StorefrontPage.vue'),
    props: true,
    meta: { title: 'Vitrina' },
  },
]

export { default as StorefrontShareCard } from './components/StorefrontShareCard.vue'
