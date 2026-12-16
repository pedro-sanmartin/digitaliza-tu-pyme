import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import StatusChip from './StatusChip.vue'
import type { OrderStatus, StockStatus } from './types'

describe('StatusChip', () => {
  it.each<[OrderStatus, string]>([
    ['nuevo', 'Nuevo'],
    ['en_preparacion', 'En preparación'],
    ['despachado', 'Despachado'],
    ['entregado', 'Entregado'],
    ['cancelado', 'Cancelado'],
  ])('pedido %s muestra icono + texto "%s"', (status, label) => {
    const wrapper = mount(StatusChip, { props: { kind: 'order', status } })
    expect(wrapper.text()).toBe(label)
    expect(wrapper.get('svg').attributes('aria-hidden')).toBe('true')
  })

  it.each<[StockStatus, string]>([
    ['normal', 'Normal'],
    ['bajo', 'Stock bajo'],
    ['agotado', 'Agotado'],
  ])('stock %s muestra icono + texto "%s"', (status, label) => {
    const wrapper = mount(StatusChip, { props: { kind: 'stock', status } })
    expect(wrapper.text()).toBe(label)
    expect(wrapper.find('svg').exists()).toBe(true)
  })

  it('cada estado de pedido usa un estilo distinto', () => {
    const statuses: OrderStatus[] = ['nuevo', 'en_preparacion', 'despachado', 'entregado', 'cancelado']
    const styles = statuses.map((status) => mount(StatusChip, { props: { kind: 'order', status } }).classes().join(' '))
    expect(new Set(styles).size).toBe(statuses.length)
  })

  it('agotado usa el token de error con texto on-error', () => {
    const wrapper = mount(StatusChip, { props: { kind: 'stock', status: 'agotado' } })
    expect(wrapper.classes()).toEqual(expect.arrayContaining(['bg-error', 'text-on-error']))
  })

  it('un estado que no corresponde al tipo no se renderiza y avisa en desarrollo', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const wrapper = mount(StatusChip, { props: { kind: 'stock', status: 'despachado' } })
    expect(wrapper.html()).toBe('<!--v-if-->')
    expect(warn).toHaveBeenCalledOnce()
  })
})
