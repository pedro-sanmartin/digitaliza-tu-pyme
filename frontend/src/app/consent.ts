import { readonly, ref } from 'vue'
import type { Router } from 'vue-router'
import { setAnalyticsSink } from './analytics'

/**
 * Consentimiento de cookies y Google Analytics 4 (STACK §9, spec 5B-1). Sin `VITE_GA_MEASUREMENT_ID` no hay banner
 * ni scripts de Google. Con él, nada de Google se carga hasta que la persona acepta; si rechaza (o cambia de opinión
 * desde "Preferencias de cookies"), se desactiva el envío y `track()` deja de tener destino.
 * Las vistas de página van sin query ni hash, y los eventos nunca llevan datos personales.
 */

export type ConsentChoice = 'accepted' | 'rejected'

export const CONSENT_STORAGE_KEY = 'dtp.cookies.v1'
const GA4_ID = /^G-[A-Z0-9]{4,20}$/
export const GTAG_SRC = 'https://www.googletagmanager.com/gtag/js'

type Gtag = (...args: unknown[]) => void

export interface ConsentWindow {
  dataLayer?: unknown[]
  gtag?: Gtag
  [disableFlag: `ga-disable-${string}`]: boolean | undefined
}

export interface ConsentDeps {
  measurementId: string | undefined
  storage: Pick<Storage, 'getItem' | 'setItem'> | null
  win: ConsentWindow
  doc: Pick<Document, 'createElement' | 'head' | 'title'>
  origin: string
}

export function createConsent(deps: ConsentDeps) {
  const id = deps.measurementId?.trim()
  const measurementId = id && GA4_ID.test(id) ? id : null
  const enabled = measurementId !== null

  const choice = ref<ConsentChoice | null>(readChoice())
  const bannerOpen = ref(enabled && choice.value === null)
  let loaded = false
  let active = false
  let currentPath: string | null = null

  function readChoice(): ConsentChoice | null {
    try {
      const value = deps.storage?.getItem(CONSENT_STORAGE_KEY)
      return value === 'accepted' || value === 'rejected' ? value : null
    } catch {
      return null
    }
  }

  function save(value: ConsentChoice): void {
    choice.value = value
    try {
      deps.storage?.setItem(CONSENT_STORAGE_KEY, value)
    } catch {
      // Sin almacenamiento (modo privado estricto): la elección vale solo para esta visita.
    }
  }

  function gtag(...args: unknown[]): void {
    deps.win.gtag?.(...args)
  }

  function loadGoogle(gaId: string): void {
    if (loaded) return
    loaded = true
    deps.win.dataLayer = deps.win.dataLayer ?? []
    const layer = deps.win.dataLayer
    // gtag.js espera el objeto `arguments`, no un arreglo (snippet oficial de Google).
    deps.win.gtag = function () {
      // eslint-disable-next-line prefer-rest-params
      layer.push(arguments)
    }
    gtag('js', new Date())
    gtag('config', gaId, { send_page_view: false })
    const script = deps.doc.createElement('script')
    script.async = true
    script.src = `${GTAG_SRC}?id=${encodeURIComponent(gaId)}`
    deps.doc.head.appendChild(script)
  }

  function activate(): void {
    if (!measurementId || active) return
    active = true
    deps.win[`ga-disable-${measurementId}`] = false
    loadGoogle(measurementId)
    setAnalyticsSink((event, params) => gtag('event', event, params))
    if (currentPath) pageView(currentPath)
  }

  function pageView(path: string): void {
    currentPath = path
    if (!loaded || choice.value !== 'accepted') return
    gtag('event', 'page_view', { page_location: `${deps.origin}${path}`, page_title: deps.doc.title })
  }

  return {
    enabled,
    choice: readonly(choice),
    bannerOpen: readonly(bannerOpen),
    accept(): void {
      save('accepted')
      bannerOpen.value = false
      activate()
    },
    reject(): void {
      save('rejected')
      bannerOpen.value = false
      active = false
      if (measurementId) deps.win[`ga-disable-${measurementId}`] = true
      setAnalyticsSink(null)
    },
    /** "Preferencias de cookies" del footer. */
    reopen(): void {
      if (enabled) bannerOpen.value = true
    },
    /** Al iniciar la app: respeta una elección anterior y registra cada vista de página (solo la ruta). */
    start(router: Pick<Router, 'afterEach'>): void {
      if (!enabled) return
      router.afterEach((to) => pageView(to.path))
      if (choice.value === 'accepted') activate()
    },
  }
}

export type Consent = ReturnType<typeof createConsent>

function browserStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export const consent: Consent = createConsent({
  measurementId: import.meta.env.VITE_GA_MEASUREMENT_ID,
  storage: browserStorage(),
  win: window as unknown as ConsentWindow,
  doc: document,
  origin: window.location.origin,
})
