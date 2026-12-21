import type { RouteMeta, RouteRecordRaw } from 'vue-router'

/**
 * Onboarding de 4 pasos (spec 1B-2). El router entrega el `meta` de las pantallas de la tienda;
 * esta ruta usa el layout de enfoque y, con la tienda ya configurada, lleva al dashboard.
 */
export const onboardingRoutes = (storeMeta: RouteMeta): RouteRecordRaw[] => [
  {
    path: '/onboarding',
    name: 'onboarding',
    component: () => import('./pages/OnboardingPage.vue'),
    meta: { ...storeMeta, layout: 'focus', requiresStore: false, onboarding: true, title: 'Configura tu tienda' },
  },
]

export { default as SetupProgressCard } from './components/SetupProgressCard.vue'
// Las mismas reglas del onboarding valen al editar la tienda en `/cuenta` (spec 4D-1).
export { isChileanMobile, NAME_MAX, validateIdentity, validatePayments, type Errors, type IdentityForm } from './lib/validation'
export { default as FormAlert } from './components/FormAlert.vue'
export { useStepForm } from './composables/useStepForm'
