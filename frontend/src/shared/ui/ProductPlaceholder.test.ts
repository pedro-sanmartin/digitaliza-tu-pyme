import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ProductPlaceholder from './ProductPlaceholder.vue'

describe('ProductPlaceholder', () => {
  it('muestra la inicial del producto (decorativa) y avisa "Sin foto" a lectores de pantalla', () => {
    const wrapper = mount(ProductPlaceholder, { props: { name: '  ñoquis caseros' } })
    const letter = wrapper.get('[aria-hidden="true"]')
    expect(letter.text()).toBe('Ñ')
    expect(wrapper.get('.sr-only').text()).toBe('Sin foto')
  })

  it('en miniatura no repite "Sin foto" (la fila ya nombra el producto)', () => {
    const wrapper = mount(ProductPlaceholder, { props: { name: 'Queque', compact: true } })
    expect(wrapper.text()).toBe('Q')
    expect(wrapper.find('.sr-only').exists()).toBe(false)
  })

  it('sin nombre usa un signo de interrogación', () => {
    expect(mount(ProductPlaceholder, { props: { name: '   ' } }).text()).toContain('?')
  })
})
