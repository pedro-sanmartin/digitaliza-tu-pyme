import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { describe, expect, it } from 'vitest'
import CookieBanner from './CookieBanner.vue'
import { createConsent, type ConsentWindow } from './consent'

function consentWith(id: string | undefined) {
  const store = new Map<string, string>()
  return createConsent({
    measurementId: id,
    storage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => void store.set(key, value) },
    win: {} as ConsentWindow,
    doc: { title: 't', createElement: document.createElement.bind(document), head: { appendChild: (node: Node) => node } } as never,
    origin: 'https://demo.example',
  })
}

async function mountBanner(id: string | undefined) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:all(.*)', component: { template: '<div />' } }] })
  await router.push('/')
  const consent = consentWith(id)
  const wrapper = mount(CookieBanner, { props: { consent }, global: { plugins: [router] }, attachTo: document.body })
  return { wrapper, consent }
}

describe('CookieBanner (spec 5B-1, criterio 2)', () => {
  it('sin GA4 configurado no se muestra', async () => {
    const { wrapper } = await mountBanner(undefined)
    expect(wrapper.find('[data-cookie-banner]').exists()).toBe(false)
  })

  it('pregunta con dos opciones del mismo peso y enlace a la política; aceptar o rechazar lo cierra', async () => {
    const { wrapper, consent } = await mountBanner('G-TEST12345')
    const banner = wrapper.get('[data-cookie-banner]')
    expect(banner.attributes('aria-labelledby')).toBe('cookies-title')
    expect(banner.get('h2').text()).toBe('¿Aceptas cookies de analítica?')
    expect(banner.get('a').attributes('href')).toBe('/privacidad')
    const buttons = banner.findAll('button')
    expect(buttons.map((button) => button.text())).toEqual(['Rechazar', 'Aceptar'])
    expect(buttons[0]?.classes()).toEqual(buttons[1]?.classes())

    await buttons[0]?.trigger('click')
    expect(consent.choice.value).toBe('rejected')
    expect(wrapper.find('[data-cookie-banner]').exists()).toBe(false)

    consent.reopen()
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()
    expect(document.activeElement).toBe(wrapper.get('[data-cookie-banner]').element)
    await wrapper.get('[data-cookie-banner]').findAll('button')[1]?.trigger('click')
    expect(consent.choice.value).toBe('accepted')
    wrapper.unmount()
  })
})
