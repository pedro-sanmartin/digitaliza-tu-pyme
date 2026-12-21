import type { QueryClient } from '@tanstack/vue-query'
import type { RouteLocationNormalized, RouteLocationRaw, Router } from 'vue-router'
import type { Role } from '@/features/auth/api/auth.api'
import { fetchStoreSetup, type StoreSetup } from '@/features/store'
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
    /** Pantalla de la tienda: sin tienda creada lleva al onboarding (spec 1B-2, decisión 2). */
    requiresStore?: boolean
    /** El onboarding: con la tienda ya configurada lleva al dashboard. */
    onboarding?: boolean
  }
}

/** Pantalla de inicio de cada rol (decisión 2.a). `admin_plataforma`: la bandeja de soporte (spec 4D-1). */
export const HOME_BY_ROLE: Readonly<Record<Role, string>> = {
  admin_tienda: '/dashboard',
  admin_plataforma: '/admin/soporte',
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

/** Estado de la tienda de la sesión; `null` si no se pudo consultar (la pantalla muestra su propio error). */
export type StoreSetupLoader = () => Promise<StoreSetup | null>

/** Decide la navegación según la sesión. Exportada para probarla sin router. */
export async function resolveNavigation(
  to: RouteLocationNormalized,
  session: Session,
  storeSetup: StoreSetupLoader = async () => null,
): Promise<true | RouteLocationRaw> {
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
  if (role === 'admin_tienda' && (to.meta.requiresStore || to.meta.onboarding)) {
    const setup = await storeSetup()
    if (to.meta.requiresStore && setup === 'none') return { name: 'onboarding' }
    if (to.meta.onboarding && setup === 'complete') return HOME_BY_ROLE.admin_tienda
  }
  return true
}

export function installGuards(router: Router, queryClient: QueryClient): void {
  router.beforeEach((to) => resolveNavigation(to, useSessionStore(), () => fetchStoreSetup(queryClient)))
}
