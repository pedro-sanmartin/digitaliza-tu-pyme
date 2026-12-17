import { nextTick } from 'vue'
import { START_LOCATION, type Router } from 'vue-router'

export const APP_NAME = 'DigitalizaTuPyme'

/** Título de la pestaña (WCAG 2.4.2): "Pedidos · DigitalizaTuPyme". */
export function documentTitle(title?: string): string {
  return title ? `${title} · ${APP_NAME}` : APP_NAME
}

/**
 * Tras navegar dentro de la app, lleva el foco al `h1` de la nueva pantalla (o a `main`) para que
 * los lectores de pantalla anuncien el cambio, y vuelve el contenido al inicio.
 */
export function focusPageHeading(root: Document = document): void {
  const main = root.getElementById('contenido')
  if (main && typeof main.scrollTo === 'function') main.scrollTo({ top: 0 })
  const target = root.querySelector<HTMLElement>('h1') ?? main
  if (!target) return
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
  target.focus({ preventScroll: true })
}

/** Título y foco por ruta (spec 0D-1, alcance 7 y 8). En la primera carga el foco no se mueve. */
export function installRouteEffects(router: Router): void {
  router.afterEach(async (to, from, failure) => {
    if (failure) return
    document.title = documentTitle(to.meta.title)
    if (from === START_LOCATION) return
    await nextTick()
    focusPageHeading()
  })
}
