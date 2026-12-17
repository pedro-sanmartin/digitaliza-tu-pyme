import type { RouteRecordRaw } from 'vue-router'
import { PRIVACIDAD } from './content/privacidad'
import { TERMINOS } from './content/terminos'

// Páginas legales públicas (spec 1A-1, alcance 4). Se abren desde el registro y el footer.
export const legalRoutes: RouteRecordRaw[] = [
  {
    path: '/terminos',
    name: 'terminos',
    component: () => import('./pages/LegalPage.vue'),
    props: { doc: TERMINOS },
    meta: { layout: 'public', title: TERMINOS.title },
  },
  {
    path: '/privacidad',
    name: 'privacidad',
    component: () => import('./pages/LegalPage.vue'),
    props: { doc: PRIVACIDAD },
    meta: { layout: 'public', title: PRIVACIDAD.title },
  },
]

export type { LegalDocument, LegalSection } from './content/types'
