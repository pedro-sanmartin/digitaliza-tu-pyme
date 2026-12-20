import { VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Plugin } from 'vue'
import { ApiError } from '@/app/http'
import { createQueryClient } from '@/app/query'
import { createTestRouter } from '@/shared/testing/router'
import { ordersApi, type OrderDetail, type OrderListItem } from '../api/orders.api'
import ConfirmStatusDialog from './ConfirmStatusDialog.vue'
import OrderDialog from './OrderDialog.vue'
import OrderList from './OrderList.vue'

/** Componentes de la spec 3A-2. Los códigos de prueba no usan "#" (check-tokens). */

vi.mock('../api/orders.api', async (original) => ({
  ...(await original<typeof import('../api/orders.api')>()),
  ordersApi: { list: vi.fn(), get: vi.fn(), changeStatus: vi.fn(), create: vi.fn() },
}))

const item = (overrides: Partial<OrderListItem> = {}): OrderListItem => ({
  id: 'o-1',
  orderCode: 'PED-292',
  customerName: 'Juan Pérez',
  channel: 'web',
  totalClp: 3000,
  status: 'nuevo',
  createdAt: '2026-12-17T23:01:00.000Z',
  lines: [{ name: 'Marraqueta', quantity: 2 }],
  ...overrides,
})

const detail = (overrides: Partial<OrderDetail> = {}): OrderDetail => ({
  id: 'o-1',
  orderCode: 'PED-292',
  status: 'en_preparacion',
  channel: 'whatsapp',
  customer: { name: 'Juan Pérez', phone: '+56987654321', email: 'juan@example.com' },
  subtotalClp: 3000,
  totalClp: 3000,
  createdAt: '2026-12-17T23:01:00.000Z',
  deliveredAt: null,
  lines: [{ productId: 'p-1', name: 'Marraqueta', quantity: 2, unitPriceClp: 1500, subtotalClp: 3000 }],
  transitions: ['despachado', 'cancelado'],
  ...overrides,
})

async function plugins(): Promise<(Plugin | [Plugin, ...unknown[]])[]> {
  return [await createTestRouter('/pedidos'), [VueQueryPlugin, { queryClient: createQueryClient() }]]
}

afterEach(() => vi.clearAllMocks())

describe('OrderList (alcance 2)', () => {
  it('muestra el resumen y el siguiente paso con nombre propio', async () => {
    const items = [
      item(),
      item({ id: 'o-2', orderCode: 'PED-291', status: 'en_preparacion', lines: [{ name: 'Hallulla', quantity: 10 }, { name: 'Empanada de pino', quantity: 5 }] }),
      item({ id: 'o-3', orderCode: 'PED-287', status: 'entregado' }),
    ]
    const wrapper = mount(OrderList, { props: { items }, global: { plugins: await plugins() } })

    expect(wrapper.find('table caption').text()).toContain('Tus pedidos')
    expect(wrapper.text()).toContain('10 Hallulla + 5 Empanada de pino')
    // Tabla y tarjeta: cada acción aparece dos veces.
    expect(wrapper.findAll('button[aria-label="Aceptar pedido PED-292"]')).toHaveLength(2)
    expect(wrapper.findAll('button[aria-label="Marcar despachado pedido PED-291"]')).toHaveLength(2)
    expect(wrapper.findAll('button[aria-label^="Marcar"][aria-label$="PED-287"]')).toHaveLength(0)
    expect(wrapper.findAll('button[aria-label="Ver detalle del pedido PED-287"]')).toHaveLength(2)

    await wrapper.get('button[aria-label="Marcar despachado pedido PED-291"]').trigger('click')
    await wrapper.get('button[aria-label="Ver detalle del pedido PED-287"]').trigger('click')
    expect(wrapper.emitted('action')?.[0]?.[1]).toBe('despachado')
    expect((wrapper.emitted('open')?.[0]?.[0] as OrderListItem).id).toBe('o-3')
  })

  it('desactiva los botones del pedido que está cambiando', async () => {
    const wrapper = mount(OrderList, { props: { items: [item()], busyId: 'o-1' }, global: { plugins: await plugins() } })
    expect(wrapper.get('button[aria-label="Aceptar pedido PED-292"]').attributes('disabled')).toBeDefined()
  })
})

describe('ConfirmStatusDialog (decisión 1)', () => {
  it('al despachar muestra lo que se descontará y confirma sin motivo', async () => {
    const wrapper = mount(ConfirmStatusDialog, {
      props: { open: true, pending: { orderCode: 'PED-291', lines: [{ name: 'Torta de chocolate', quantity: 1 }], target: 'despachado' } },
      global: { plugins: await plugins() },
      attachTo: document.body,
    })
    await flushPromises()
    expect(wrapper.text()).toContain('Despachar el pedido PED-291')
    expect(wrapper.text()).toContain('Se descontarán de tu stock: 1 Torta de chocolate.')
    expect(wrapper.find('textarea').exists()).toBe(false)

    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('confirm')?.[0]).toEqual([null])
    wrapper.unmount()
  })

  it('al cancelar envía el motivo y muestra los errores de la API', async () => {
    const wrapper = mount(ConfirmStatusDialog, {
      props: {
        open: true,
        pending: { orderCode: 'PED-289', lines: [], target: 'cancelado' },
        error: { message: 'No hay stock suficiente para este pedido.', items: ['Sopaipillas está agotado; el pedido lleva 20.'] },
      },
      global: { plugins: await plugins() },
      attachTo: document.body,
    })
    await flushPromises()
    await wrapper.get('textarea').setValue('  La clienta no puede retirarlo  ')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('confirm')?.[0]).toEqual(['La clienta no puede retirarlo'])
    expect(wrapper.get('[role="alert"]').text()).toContain('Sopaipillas está agotado')
    wrapper.unmount()
  })
})

describe('OrderDialog (alcance 4)', () => {
  it('muestra el detalle, el contacto y las transiciones permitidas', async () => {
    vi.mocked(ordersApi.get).mockResolvedValue(detail())
    const wrapper = mount(OrderDialog, {
      props: { open: true, orderId: 'o-1' },
      global: { plugins: await plugins() },
      attachTo: document.body,
    })
    await flushPromises()

    expect(wrapper.text()).toContain('Pedido PED-292')
    expect(wrapper.text()).toContain('+56 9 8765 4321')
    expect(wrapper.text()).toContain('2 × Marraqueta')
    expect(wrapper.get('a[href="https://wa.me/56987654321"]').attributes('target')).toBe('_blank')
    expect(wrapper.find('a[href="mailto:juan@example.com"]').exists()).toBe(true)

    const buttons = wrapper.findAll('button').map((button) => button.text())
    expect(buttons).toContain('Marcar despachado')
    expect(buttons).toContain('Cancelar pedido')
    await wrapper.findAll('button').find((button) => button.text() === 'Marcar despachado')?.trigger('click')
    expect(wrapper.emitted('action')?.[0]?.[1]).toBe('despachado')
    wrapper.unmount()
  })

  it('sin teléfono ni correo no ofrece contacto', async () => {
    vi.mocked(ordersApi.get).mockResolvedValue(detail({ customer: { name: 'Ana', phone: null, email: null }, transitions: [] }))
    const wrapper = mount(OrderDialog, { props: { open: true, orderId: 'o-1' }, global: { plugins: await plugins() }, attachTo: document.body })
    await flushPromises()
    expect(wrapper.find('a[href^="https://wa.me"]').exists()).toBe(false)
    expect(wrapper.find('a[href^="mailto:"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('un pedido que no existe muestra "No encontramos ese pedido"', async () => {
    vi.mocked(ordersApi.get).mockRejectedValue(
      await ApiError.fromResponse(
        new Response(JSON.stringify({ status: 404, detail: 'Pedido no encontrado.' }), {
          status: 404,
          headers: { 'content-type': 'application/problem+json' },
        }),
      ),
    )
    const wrapper = mount(OrderDialog, { props: { open: true, orderId: 'o-9' }, global: { plugins: await plugins() }, attachTo: document.body })
    await flushPromises()
    expect(wrapper.text()).toContain('No encontramos ese pedido')
    wrapper.unmount()
  })
})
