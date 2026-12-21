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

const FIELD = 'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])'

/**
 * Foco en el destino de un ancla (`#registro`, spec 1A-1): si contiene un formulario, su primer campo;
 * si no, el elemento mismo. No desplaza la página: eso lo hace quien navega. `false` si no existe.
 */
export function focusAnchorTarget(id: string, root: Document = document): boolean {
  const target = root.getElementById(id)
  if (!target) return false
  const field = target.querySelector<HTMLElement>(FIELD)
  if (field) {
    field.focus({ preventScroll: true })
    return true
  }
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
  target.focus({ preventScroll: true })
  return true
}

/**
 * Espera a que aparezca el destino de un ancla: algunas pantallas lo pintan después de cargar sus datos
 * (`/cuenta#mi-plan` al volver de WebPay, spec 4B-1). `null` si no aparece en `timeoutMs`.
 */
export function waitForElement(id: string, timeoutMs = 3000, root: Document = document): Promise<HTMLElement | null> {
  const found = root.getElementById(id)
  if (found) return Promise.resolve(found)
  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      const element = root.getElementById(id)
      if (!element) return
      done(element)
    })
    const timer = setTimeout(() => done(null), timeoutMs)
    function done(element: HTMLElement | null): void {
      observer.disconnect()
      clearTimeout(timer)
      resolve(element)
    }
    observer.observe(root.body, { childList: true, subtree: true })
  })
}

/** Desplazamiento suave hacia un elemento, salvo que la persona prefiera menos movimiento. */
export function scrollBehavior(win: Window = window): ScrollBehavior {
  return win.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
}

/**
 * Título y foco por ruta (spec 0D-1, alcance 7 y 8). En la primera carga el foco no se mueve.
 * Con un ancla en la URL (`/#registro`) el foco va a ese destino en vez del `h1` (spec 1A-1).
 * Si solo cambian los parámetros de la misma pantalla (búsqueda, filtros, `?pedido=`), el foco y el
 * scroll se quedan donde están: moverlos interrumpiría a quien escribe en un buscador o cerraría su
 * lugar en la lista (spec 3A-2). Cambiar de página (`?pagina=`) sí vuelve arriba, como otra pantalla.
 */
export function installRouteEffects(router: Router): void {
  router.afterEach(async (to, from, failure) => {
    if (failure) return
    document.title = documentTitle(to.meta.title)
    if (from === START_LOCATION) return
    if (to.path === from.path && to.hash === from.hash && to.query.pagina === from.query.pagina) return
    await nextTick()
    if (to.hash) {
      const id = decodeURIComponent(to.hash.slice(1))
      if (await waitForElement(id) && focusAnchorTarget(id)) return
    }
    focusPageHeading()
  })
}
