import type { RouteRecordRaw } from 'vue-router'

// Landing pública con registro (spec 1A-1). Ocupa todo el ancho: arma sus propias secciones.
export const landingRoutes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'landing',
    component: () => import('./pages/LandingPage.vue'),
    meta: { layout: 'public', fullWidth: true, title: 'Tu tienda en línea en 30 minutos' },
  },
]
