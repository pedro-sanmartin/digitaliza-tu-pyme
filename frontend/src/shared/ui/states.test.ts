import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import AppBadge from './AppBadge.vue'
import AppCard from './AppCard.vue'
import EmptyState from './EmptyState.vue'
import ErrorState from './ErrorState.vue'
import SkeletonBlock from './SkeletonBlock.vue'

describe('SkeletonBlock', () => {
  it('anuncia la carga con role="status" y oculta los bloques', () => {
    const wrapper = mount(SkeletonBlock, { props: { lines: 3, label: 'Cargando pedidos' } })
    expect(wrapper.attributes('role')).toBe('status')
    expect(wrapper.text()).toBe('Cargando pedidos')
    expect(wrapper.findAll('[aria-hidden="true"]')).toHaveLength(3)
  })

  it('con shape circle renderiza un solo bloque redondo', () => {
    const wrapper = mount(SkeletonBlock, { props: { shape: 'circle' } })
    expect(wrapper.findAll('.rounded-full')).toHaveLength(1)
  })
})

describe('EmptyState', () => {
  it('muestra título, descripción y la acción', () => {
    const wrapper = mount(EmptyState, {
      props: { title: 'Aún no tienes pedidos', description: 'Comparte tu vitrina.' },
      slots: { action: '<button>Compartir mi vitrina</button>' },
    })
    expect(wrapper.get('h3').text()).toBe('Aún no tienes pedidos')
    expect(wrapper.text()).toContain('Comparte tu vitrina.')
    expect(wrapper.get('button').text()).toBe('Compartir mi vitrina')
  })
})

describe('ErrorState', () => {
  it('es una alerta con mensaje legible y botón Reintentar', async () => {
    const wrapper = mount(ErrorState)
    expect(wrapper.attributes('role')).toBe('alert')
    expect(wrapper.text()).toContain('No pudimos cargar la información')
    const button = wrapper.get('button')
    expect(button.text()).toContain('Reintentar')
    await button.trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })

  it('mientras reintenta no emite otro retry', async () => {
    const wrapper = mount(ErrorState, { props: { retrying: true } })
    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('retry')).toBeUndefined()
  })
})

describe('AppBadge', () => {
  it.each([
    ['neutral', 'bg-surface-container-high'],
    ['info', 'bg-accent'],
    ['success', 'bg-secondary-container'],
    ['warning', 'border-error'],
    ['danger', 'bg-error'],
  ] as const)('tono %s usa tokens', (tone, expectedClass) => {
    const wrapper = mount(AppBadge, { props: { tone }, slots: { default: '3' } })
    expect(wrapper.classes()).toContain(expectedClass)
    expect(wrapper.text()).toBe('3')
  })
})

describe('AppCard', () => {
  it('renderiza header, contenido y footer en la etiqueta pedida', () => {
    const wrapper = mount(AppCard, {
      props: { as: 'article', variant: 'interactive' },
      slots: { header: '<h3>Título</h3>', default: '<p>Cuerpo</p>', footer: '<button>Acción</button>' },
    })
    expect(wrapper.element.tagName).toBe('ARTICLE')
    expect(wrapper.find('header h3').text()).toBe('Título')
    expect(wrapper.find('footer button').text()).toBe('Acción')
    expect(wrapper.classes()).toContain('hover:shadow-md')
  })

  it('sin slots de header y footer no los renderiza', () => {
    const wrapper = mount(AppCard, { slots: { default: 'Cuerpo' } })
    expect(wrapper.find('header').exists()).toBe(false)
    expect(wrapper.find('footer').exists()).toBe(false)
  })
})
