import type { RouteMeta, RouteRecordRaw } from 'vue-router'

/**
 * Soporte y encuesta NPS (spec 4D-1): la tarjeta "Soporte" de `/cuenta`, la encuesta del Inicio y la bandeja
 * del equipo (`/admin/soporte`). El router entrega el `meta` de las pantallas de `admin_plataforma`.
 */
export const supportRoutes = (adminMeta: RouteMeta): RouteRecordRaw[] => [
  {
    path: '/admin/soporte',
    name: 'admin-soporte',
    component: () => import('./pages/SupportInboxPage.vue'),
    meta: { ...adminMeta, title: 'Bandeja de soporte' },
  },
]

export { default as SupportCard } from './components/SupportCard.vue'
export { default as NpsCard } from './components/NpsCard.vue'
