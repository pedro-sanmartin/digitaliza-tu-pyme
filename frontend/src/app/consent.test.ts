import { afterEach, describe, expect, it } from 'vitest'
import { setAnalyticsSink, track } from './analytics'
import { CONSENT_STORAGE_KEY, createConsent, GTAG_SRC, type ConsentWindow } from './consent'

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value), data }
}

function setup(options: { id?: string; stored?: string } = {}) {
  const storage = memoryStorage(options.stored ? { [CONSENT_STORAGE_KEY]: options.stored } : {})
  const win: ConsentWindow = {}
  const scripts: HTMLScriptElement[] = []
  const doc = {
    title: 'Inicio · DigitalizaTuPyme',
    createElement: document.createElement.bind(document),
    head: { appendChild: (node: HTMLScriptElement) => (scripts.push(node), node) },
  } as unknown as Pick<Document, 'createElement' | 'head' | 'title'>
  const hooks: ((to: { path: string }) => void)[] = []
  const router = { afterEach: (hook: (to: { path: string }) => void) => (hooks.push(hook), () => {}) }
  const consent = createConsent({ measurementId: options.id ?? 'G-TEST12345', storage, win, doc, origin: 'https://demo.example' })
  const navigate = (path: string) => hooks.forEach((hook) => hook({ path }))
  /** Lo que gtag dejó en dataLayer, como arreglos. */
  const calls = () => (win.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>))
  return { consent, storage, win, scripts, router, navigate, calls }
}

afterEach(() => setAnalyticsSink(null))

describe('consentimiento de cookies y GA4 (spec 5B-1, criterios 1 y 2)', () => {
  it('sin ID de GA4 (o con uno inválido) no hay banner, ni scripts, ni envíos', () => {
    for (const id of ['', 'UA-123', 'G-<script>']) {
      const { consent, scripts, router, navigate, win } = setup({ id })
      consent.start(router as never)
      navigate('/')
      expect(consent.enabled).toBe(false)
      expect(consent.bannerOpen.value).toBe(false)
      consent.reopen()
      expect(consent.bannerOpen.value).toBe(false)
      expect(scripts).toHaveLength(0)
      expect(win.dataLayer).toBeUndefined()
    }
  })

  it('con ID: el banner aparece y nada de Google se carga antes de aceptar', () => {
    const { consent, scripts, router, navigate, win } = setup()
    consent.start(router as never)
    navigate('/registro')
    track('onboarding_step', { step: 1 })
    expect(consent.bannerOpen.value).toBe(true)
    expect(scripts).toHaveLength(0)
    expect(win.dataLayer).toBeUndefined()
  })

  it('al aceptar carga gtag una sola vez, registra la vista actual sin query y envía los eventos de track()', () => {
    const { consent, scripts, router, navigate, calls, storage } = setup()
    consent.start(router as never)
    navigate('/onboarding')
    consent.accept()

    expect(storage.data.get(CONSENT_STORAGE_KEY)).toBe('accepted')
    expect(consent.bannerOpen.value).toBe(false)
    expect(scripts.map((script) => script.src)).toEqual([`${GTAG_SRC}?id=G-TEST12345`])
    expect(scripts[0]?.async).toBe(true)

    track('onboarding_step', { step: 2 })
    navigate('/dashboard')
    consent.accept()
    expect(scripts).toHaveLength(1)

    expect(calls().slice(1)).toEqual([
      ['config', 'G-TEST12345', { send_page_view: false }],
      ['event', 'page_view', { page_location: 'https://demo.example/onboarding', page_title: 'Inicio · DigitalizaTuPyme' }],
      ['event', 'onboarding_step', { step: 2 }],
      ['event', 'page_view', { page_location: 'https://demo.example/dashboard', page_title: 'Inicio · DigitalizaTuPyme' }],
    ])
    expect(calls()[0]?.[0]).toBe('js')
  })

  it('al rechazar no carga nada y se recuerda; después de aceptar, rechazar corta los envíos', () => {
    const rejected = setup()
    rejected.consent.start(rejected.router as never)
    rejected.consent.reject()
    expect(rejected.storage.data.get(CONSENT_STORAGE_KEY)).toBe('rejected')
    expect(rejected.scripts).toHaveLength(0)

    const later = setup()
    later.consent.start(later.router as never)
    later.consent.accept()
    later.consent.reopen()
    expect(later.consent.bannerOpen.value).toBe(true)
    later.consent.reject()
    expect(later.win['ga-disable-G-TEST12345']).toBe(true)
    const before = later.calls().length
    track('onboarding_complete', {})
    later.navigate('/productos')
    expect(later.calls()).toHaveLength(before)
  })

  it('una elección guardada se respeta al volver: aceptada activa GA4 sin banner; rechazada, ni banner ni script', () => {
    const accepted = setup({ stored: 'accepted' })
    accepted.consent.start(accepted.router as never)
    expect(accepted.consent.bannerOpen.value).toBe(false)
    expect(accepted.scripts).toHaveLength(1)

    const rejected = setup({ stored: 'rejected' })
    rejected.consent.start(rejected.router as never)
    expect(rejected.consent.bannerOpen.value).toBe(false)
    expect(rejected.scripts).toHaveLength(0)
  })
})
