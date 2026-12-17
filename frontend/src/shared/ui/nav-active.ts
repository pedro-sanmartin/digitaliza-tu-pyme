import type { RouteLocationNormalizedLoaded } from 'vue-router'
import type { NavItem } from './types'

/**
 * ¿Es `item` la sección actual? Con `activeOn`, decide el nombre de la ruta (así una ruta hija
 * marca a su sección); sin él, solo la ruta exacta del enlace.
 */
export function isNavItemActive(item: NavItem, route: RouteLocationNormalizedLoaded, isExactActive: boolean): boolean {
  if (item.activeOn) return typeof route.name === 'string' && item.activeOn.includes(route.name)
  return isExactActive
}
