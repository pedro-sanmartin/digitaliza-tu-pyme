import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { Store } from '@lucide/vue'
import AppButton from './AppButton.vue'
import { createTestRouter } from '../testing/router'

describe('AppButton', () => {
  it('renderiza un button type="button" con el texto', () => {
    const wrapper = mount(AppButton, { slots: { default: 'Crear mi tienda gratis' } })
    const button = wrapper.get('button')
    expect(button.attributes('type')).toBe('button')
    expect(button.text()).toContain('Crear mi tienda gratis')
  })

  it('aplica la variante primary (verde de conversión con texto on-secondary)', () => {
    const wrapper = mount(AppButton, { slots: { default: 'Aceptar' } })
    expect(wrapper.classes()).toEqual(expect.arrayContaining(['bg-secondary', 'text-on-secondary']))
  })

  it.each([
    ['secondary', 'border-primary'],
    ['ghost', 'bg-transparent'],
    ['danger', 'bg-error'],
  ] as const)('aplica la variante %s', (variant, expectedClass) => {
    const wrapper = mount(AppButton, { props: { variant }, slots: { default: 'X' } })
    expect(wrapper.classes()).toContain(expectedClass)
  })

  it('con href es un enlace externo que se abre en otra pestaña sin acceso a esta (spec 1B-2)', () => {
    const wrapper = mount(AppButton, { props: { href: 'https://wa.me/?text=hola' }, slots: { default: 'Compartir' } })
    const link = wrapper.get('a')
    expect(link.attributes()).toMatchObject({ href: 'https://wa.me/?text=hola', target: '_blank', rel: 'noopener noreferrer' })
    expect(link.text()).toContain('(se abre en otra pestaña)')
    const disabled = mount(AppButton, { props: { href: 'https://wa.me/', disabled: true }, slots: { default: 'X' } })
    expect(disabled.find('a').exists()).toBe(false)
  })

  it('emite click cuando está activo', async () => {
    const wrapper = mount(AppButton, { slots: { default: 'Guardar' } })
    await wrapper.trigger('click')
    expect(wrapper.emitted('click')).toHaveLength(1)
  })

  it('no emite click si está deshabilitado', async () => {
    const wrapper = mount(AppButton, { props: { disabled: true }, slots: { default: 'Guardar' } })
    expect(wrapper.get('button').attributes()).toHaveProperty('disabled')
    await wrapper.trigger('click')
    expect(wrapper.emitted('click')).toBeUndefined()
  })

  it('con loading no emite click, queda aria-busy y anuncia "Cargando"', async () => {
    const wrapper = mount(AppButton, { props: { loading: true }, slots: { default: 'Guardar' } })
    const button = wrapper.get('button')
    expect(button.attributes('aria-busy')).toBe('true')
    expect(button.attributes()).toHaveProperty('disabled')
    expect(wrapper.get('.sr-only').text()).toBe('Cargando')
    await wrapper.trigger('click')
    expect(wrapper.emitted('click')).toBeUndefined()
  })

  it('muestra el icono decorativo con aria-hidden', () => {
    const wrapper = mount(AppButton, { props: { icon: Store }, slots: { default: 'Tienda' } })
    expect(wrapper.get('svg').attributes('aria-hidden')).toBe('true')
  })

  it('con block ocupa el ancho completo', () => {
    const wrapper = mount(AppButton, { props: { block: true }, slots: { default: 'X' } })
    expect(wrapper.classes()).toContain('w-full')
  })

  it('con to se renderiza como enlace del router', async () => {
    const router = await createTestRouter()
    const wrapper = mount(AppButton, {
      props: { to: '/productos' },
      slots: { default: 'Productos' },
      global: { plugins: [router] },
    })
    expect(wrapper.get('a').attributes('href')).toBe('/productos')
  })

  it('con to y deshabilitado se renderiza como botón deshabilitado (no navega)', async () => {
    const router = await createTestRouter()
    const wrapper = mount(AppButton, {
      props: { to: '/productos', disabled: true },
      slots: { default: 'Productos' },
      global: { plugins: [router] },
    })
    expect(wrapper.find('a').exists()).toBe(false)
    expect(wrapper.get('button').attributes()).toHaveProperty('disabled')
  })
})
