import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { PRIVACIDAD } from '../content/privacidad'
import { TERMINOS } from '../content/terminos'
import { legalRoutes } from '../index'
import LegalPage from './LegalPage.vue'

describe('LegalPage (spec 1A-1, alcance 4)', () => {
  it('sin secciones muestra el título y "Texto en preparación" (criterio 6)', () => {
    const wrapper = mount(LegalPage, { props: { doc: { title: 'Términos y condiciones', updatedAt: '', demo: true, sections: [] } } })
    expect(wrapper.get('h1').text()).toBe('Términos y condiciones')
    expect(wrapper.get('[role="status"]').text()).toContain('Texto en preparación')
    expect(wrapper.find('[data-legal-demo]').exists()).toBe(false)
  })

  it('Términos y Privacidad son de demostración: aviso visible, fecha y secciones (5B-1, D-27)', () => {
    for (const doc of [TERMINOS, PRIVACIDAD]) {
      const wrapper = mount(LegalPage, { props: { doc } })
      expect(wrapper.get('h1').text()).toBe(doc.title)
      expect(wrapper.get('[data-legal-demo]').text()).toBe(
        'Texto de demostración: no fue revisado por un abogado y no tiene validez legal.',
      )
      expect(wrapper.text()).toContain('Última actualización: 21 de diciembre de 2026')
      expect(wrapper.findAll('h2').length).toBeGreaterThanOrEqual(6)
      expect(wrapper.find('[role="status"]').exists()).toBe(false)
    }
  })

  it('la privacidad explica cookies, descarga de datos y eliminación de la cuenta (RB-08)', () => {
    const text = mount(LegalPage, { props: { doc: PRIVACIDAD } }).text()
    expect(text).toContain('Preferencias de cookies')
    expect(text).toContain('descargar una copia de tus datos')
    expect(text).toContain('eliminar tu cuenta')
    expect(text).toContain('Ley 19.628')
  })

  it('con el texto pegado muestra sus secciones y la fecha, sin el aviso', () => {
    const wrapper = mount(LegalPage, {
      props: {
        doc: {
          title: 'Política de privacidad',
          updatedAt: '2027-01-15',
          sections: [{ heading: '1. Qué datos tratamos', paragraphs: ['Primer párrafo.', 'Segundo párrafo.'] }],
        },
      },
    })
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
    expect(wrapper.find('[data-legal-demo]').exists()).toBe(false)
    expect(wrapper.get('h2').text()).toBe('1. Qué datos tratamos')
    expect(wrapper.findAll('section p')).toHaveLength(2)
    expect(wrapper.text()).toContain('Última actualización: 15 de enero de 2027')
  })

  it('el título de cada ruta es el de su texto (las rutas no importan el contenido, spec 5B-1)', () => {
    expect(legalRoutes.map((route) => [route.path, route.meta?.title])).toEqual([
      ['/terminos', TERMINOS.title],
      ['/privacidad', PRIVACIDAD.title],
    ])
  })
})
