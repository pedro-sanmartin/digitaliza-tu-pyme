import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { PRIVACIDAD } from '../content/privacidad'
import { TERMINOS } from '../content/terminos'
import LegalPage from './LegalPage.vue'

describe('LegalPage (spec 1A-1, alcance 4)', () => {
  it('sin texto aprobado muestra el título y "Texto en preparación" (criterio 6)', () => {
    for (const doc of [TERMINOS, PRIVACIDAD]) {
      const wrapper = mount(LegalPage, { props: { doc } })
      expect(wrapper.get('h1').text()).toBe(doc.title)
      expect(wrapper.get('[role="status"]').text()).toContain('Texto en preparación')
    }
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
    expect(wrapper.get('h2').text()).toBe('1. Qué datos tratamos')
    expect(wrapper.findAll('section p')).toHaveLength(2)
    expect(wrapper.text()).toContain('Última actualización: 15 de enero de 2027')
  })
})
