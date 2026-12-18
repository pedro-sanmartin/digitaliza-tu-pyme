import { describe, expect, it } from 'vitest'
import { formatWhatsapp, storefrontUrl, whatsappShareUrl } from './links'

describe('enlaces de la tienda (spec 1B-2, alcance 8)', () => {
  it('la vitrina vive en /t/:slug del mismo origen (D-09)', () => {
    expect(storefrontUrl('panaderia-dona-rosa', 'https://digitalizatupyme.cl')).toBe('https://digitalizatupyme.cl/t/panaderia-dona-rosa')
    expect(storefrontUrl('pan')).toBe(`${window.location.origin}/t/pan`)
  })

  it('compartir por WhatsApp lleva el mensaje codificado', () => {
    const url = whatsappShareUrl('Doña Rosa & Hijos', 'https://x.cl/t/dona-rosa')
    expect(url.startsWith('https://wa.me/?text=')).toBe(true)
    expect(decodeURIComponent(url.slice('https://wa.me/?text='.length))).toBe('¡Visita mi tienda Doña Rosa & Hijos! https://x.cl/t/dona-rosa')
  })

  it.each([
    ['+56912345678', '9 1234 5678'],
    ['56912345678', '9 1234 5678'],
    [null, ''],
    ['+5622345678', ''],
  ])('formatWhatsapp(%s) → "%s"', (value, expected) => {
    expect(formatWhatsapp(value)).toBe(expected)
  })
})
