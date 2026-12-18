import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { Wallet } from '@lucide/vue'
import KpiCard from './KpiCard.vue'
import { createTestRouter } from '../testing/router'

describe('KpiCard', () => {
  it('muestra etiqueta y valor numérico con miles es-CL en fuente mono', () => {
    const wrapper = mount(KpiCard, { props: { label: 'Productos publicados', value: 1240 } })
    expect(wrapper.text()).toContain('Productos publicados')
    const value = wrapper.get('.font-mono')
    expect(value.text()).toBe('1.240')
  })

  it('muestra un valor ya formateado tal cual', () => {
    const wrapper = mount(KpiCard, { props: { label: 'Ventas de hoy', value: '$184.500' } })
    expect(wrapper.get('.font-mono').text()).toBe('$184.500')
  })

  it('anuncia la tendencia con texto para lectores de pantalla', () => {
    const up = mount(KpiCard, { props: { label: 'Ventas', value: 1, trend: { direction: 'up', percent: 12 } } })
    expect(up.text()).toContain('Aumento de')
    expect(up.text()).toContain('12 %')
    const down = mount(KpiCard, { props: { label: 'Ventas', value: 1, trend: { direction: 'down', percent: 4 } } })
    expect(down.text()).toContain('Baja de')
  })

  it('el icono es decorativo', () => {
    const wrapper = mount(KpiCard, { props: { label: 'Ventas', value: 1, icon: Wallet } })
    expect(wrapper.get('svg').attributes('aria-hidden')).toBe('true')
  })

  it('sin to es un article; con to es un enlace', async () => {
    expect(mount(KpiCard, { props: { label: 'A', value: 1 } }).element.tagName).toBe('ARTICLE')
    const router = await createTestRouter()
    const link = mount(KpiCard, { props: { label: 'Pedidos', value: 8, to: '/pedidos' }, global: { plugins: [router] } })
    expect(link.get('a').attributes('href')).toBe('/pedidos')
  })

  it('el slot de acción solo se muestra sin to (un enlace no puede contener un botón)', async () => {
    const slots = { default: '<button type="button">Mejorar plan</button>' }
    expect(mount(KpiCard, { props: { label: 'Productos', value: 24 }, slots }).find('button').exists()).toBe(true)
    const router = await createTestRouter()
    const link = mount(KpiCard, { props: { label: 'Productos', value: 24, to: '/productos' }, slots, global: { plugins: [router] } })
    expect(link.find('button').exists()).toBe(false)
  })
})
