import type { RouteRecordRaw } from 'vue-router'

// API pública del módulo de autenticación (spec 0C-2).
export const authRoutes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('./pages/LoginPage.vue'),
    meta: { guestOnly: true },
  },
]

export { authApi, type AuthResponse, type Credentials, type Role, type User } from './api/auth.api'
export { useLogout } from './composables/useLogout'
