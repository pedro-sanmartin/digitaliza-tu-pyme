import type { RouteRecordRaw } from 'vue-router'

// Páginas legales públicas (spec 1A-1, alcance 4). Se abren desde el registro y el footer.
// Cada texto se carga con su página (spec 5B-1): no pesa en la carga inicial de la landing.
export const legalRoutes: RouteRecordRaw[] = [
  {
    path: '/terminos',
    name: 'terminos',
    component: () => import('./pages/TerminosPage.vue'),
    meta: { layout: 'public', title: 'Términos y condiciones' },
  },
  {
    path: '/privacidad',
    name: 'privacidad',
    component: () => import('./pages/PrivacidadPage.vue'),
    meta: { layout: 'public', title: 'Política de privacidad' },
  },
]

export type { LegalDocument, LegalSection } from './content/types'
