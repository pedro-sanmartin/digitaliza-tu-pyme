import type { RouteLocationNormalized, RouteLocationRaw, Router } from 'vue-router'
import type { Role } from '@/features/auth/api/auth.api'
import { useSessionStore } from '@/stores/session'

declare module 'vue-router' {
  interface RouteMeta {
    /** La ruta exige sesión (.cursorrules §5: autenticado por defecto en las pantallas privadas). */
    requiresAuth?: boolean
    /** Roles permitidos; si falta, cualquier usuario autenticado. */
    roles?: Role[]
    /** Solo para quien no tiene sesión (login): con sesión se redirige a la app. */
    guestOnly?: boolean
    /** Pública, pero necesita saber si hay sesión (404: "Volver al inicio" según la sesión, spec 0D-1). */
    loadSession?: boolean
  }
}

/** Pantalla de inicio de cada rol (decisión 2.a). `admin_plataforma` aún no tiene pantallas (Sprint 4). */
export const HOME_BY_ROLE: Readonly<Record<Role, string>> = {
  admin_tienda: '/dashboard',
  admin_plataforma: '/',
}

/**
 * Solo se acepta como `redirect` una ruta interna: empieza con `/`, no con `//` ni `/\`
 * (evita redirecciones abiertas) y no apunta al propio login.
 */
export function safeRedirect(value: unknown): string | null {
  if (typeof value !== 'string' || !value.startsWith('/')) return null
  if (value.startsWith('//') || value.startsWith('/\\')) return null
  if (value === '/login' || value.startsWith('/login?') || value.startsWith('/login#')) return null
  return value
}

type Session = Pick<ReturnType<typeof useSessionStore>, 'restore' | 'isAuthenticated' | 'user'>

/** Decide la navegación según la sesión. Exportada para probarla sin router. */
export async function resolveNavigation(to: RouteLocationNormalized, session: Session): Promise<true | RouteLocationRaw> {
  if (to.meta.requiresAuth || to.meta.guestOnly || to.meta.loadSession) await session.restore()

  if (to.meta.requiresAuth && !session.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  const role = session.user?.role
  if (to.meta.requiresAuth && to.meta.roles && role && !to.meta.roles.includes(role)) {
    return HOME_BY_ROLE[role]
  }
  if (to.meta.guestOnly && session.isAuthenticated && role) {
    return safeRedirect(to.query.redirect) ?? HOME_BY_ROLE[role]
  }
  return true
}

export function installGuards(router: Router): void {
  router.beforeEach((to) => resolveNavigation(to, useSessionStore()))
}
