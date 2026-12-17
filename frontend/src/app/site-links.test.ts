import { describe, expect, it } from 'vitest'
import { siteLinksFrom } from './site-links'

describe('siteLinksFrom (decisión 3.a de 1A-1)', () => {
  it('sin variables no hay enlaces: nada inventado ni roto', () => {
    expect(siteLinksFrom({})).toEqual({})
    expect(siteLinksFrom({ VITE_CONTACT_EMAIL: '  ', VITE_SUPPORT_WHATSAPP: '', VITE_INSTAGRAM_URL: ' ' })).toEqual({
      contact: undefined,
      whatsapp: undefined,
      instagram: undefined,
      facebook: undefined,
    })
  })

  it('arma mailto, el enlace de WhatsApp y las redes con https', () => {
    expect(
      siteLinksFrom({
        VITE_CONTACT_EMAIL: ' hola@digitalizatupyme.cl ',
        VITE_SUPPORT_WHATSAPP: '+56 9 1234 5678',
        VITE_INSTAGRAM_URL: 'https://instagram.com/digitalizatupyme',
        VITE_FACEBOOK_URL: 'https://facebook.com/digitalizatupyme',
      }),
    ).toEqual({
      contact: 'mailto:hola@digitalizatupyme.cl',
      whatsapp: 'https://wa.me/56912345678',
      instagram: 'https://instagram.com/digitalizatupyme',
      facebook: 'https://facebook.com/digitalizatupyme',
    })
  })

  it('descarta valores inválidos o inseguros', () => {
    const links = siteLinksFrom({
      VITE_CONTACT_EMAIL: 'no-es-correo',
      VITE_SUPPORT_WHATSAPP: '1234',
      VITE_INSTAGRAM_URL: 'javascript:alert(1)',
      VITE_FACEBOOK_URL: 'http://facebook.com/x',
    })
    expect(Object.values(links).filter(Boolean)).toEqual([])
  })
})
