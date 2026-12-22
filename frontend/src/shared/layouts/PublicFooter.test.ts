import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import PublicFooter from './PublicFooter.vue'
import type { PublicFooterLinks } from './types'

async function mountFooter(links: PublicFooterLinks, cookiePreferences = false) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:any(.*)*', component: { render: () => null } }] })
  await router.push('/')
  await router.isReady()
  return mount(PublicFooter, { props: { links, cookiePreferences }, global: { plugins: [router] } })
}

describe('PublicFooter (spec 1A-1, decisión 3.a)', () => {
  it('siempre enlaza Términos y Privacidad; sin datos no muestra contacto ni redes', async () => {
    const wrapper = await mountFooter({})
    const legal = wrapper.get('nav[aria-label="Enlaces legales"]')
    expect(legal.findAll('a').map((link) => [link.text(), link.attributes('href')])).toEqual([
      ['Términos', '/terminos'],
      ['Privacidad', '/privacidad'],
    ])
    expect(wrapper.text()).not.toContain('Contacto')
    expect(wrapper.text()).not.toContain('Soporte por WhatsApp')
    expect(wrapper.findAll('a[target="_blank"]')).toHaveLength(0)
    expect(wrapper.text()).toContain('en Chile')
  })

  it('con datos muestra contacto, Instagram, Facebook y WhatsApp en otra pestaña', async () => {
    const wrapper = await mountFooter({
      contact: 'mailto:hola@pyme.cl',
      whatsapp: 'https://wa.me/56912345678',
      instagram: 'https://instagram.com/x',
      facebook: 'https://facebook.com/x',
    })
    expect(wrapper.get('a[href="mailto:hola@pyme.cl"]').text()).toBe('Contacto')
    const external = wrapper.findAll('a[target="_blank"]')
    expect(external.map((link) => link.attributes('aria-label'))).toEqual([
      'Instagram de DigitalizaTuPyme (se abre en otra pestaña)',
      'Facebook de DigitalizaTuPyme (se abre en otra pestaña)',
      'Soporte por WhatsApp (se abre en otra pestaña)',
    ])
    for (const link of external) expect(link.attributes('rel')).toBe('noopener noreferrer')
  })

  it('solo WhatsApp: se ve su leyenda y no las otras redes', async () => {
    const wrapper = await mountFooter({ whatsapp: 'https://wa.me/56912345678' })
    expect(wrapper.text()).toContain('Soporte por WhatsApp')
    expect(wrapper.findAll('a[target="_blank"]')).toHaveLength(1)
  })

  it('muestra "Preferencias de cookies" solo con analítica configurada y emite al hacer clic (5B-1)', async () => {
    const sin = await mountFooter({})
    expect(sin.text()).not.toContain('Preferencias de cookies')
    const con = await mountFooter({}, true)
    const button = con.get('nav[aria-label="Enlaces legales"] button')
    expect(button.text()).toBe('Preferencias de cookies')
    await button.trigger('click')
    expect(con.emitted('cookie-preferences')).toHaveLength(1)
  })
})
