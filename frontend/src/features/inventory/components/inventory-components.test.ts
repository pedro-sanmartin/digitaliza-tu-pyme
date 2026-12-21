import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Plugin } from 'vue'
import { ApiError } from '@/app/http'
import { createQueryClient } from '@/app/query'
import { MY_SUBSCRIPTION_KEY, plansApi, type MySubscription } from '@/features/plans'
import { MY_STORE_KEY } from '@/features/store'
import { createTestRouter } from '@/shared/testing/router'
import { inventoryApi, type InventoryItem } from '../api/inventory.api'
import { INVENTORY_ALERTS_KEY } from '../queries'
import AlertSettingsDialog from './AlertSettingsDialog.vue'
import InventoryBell from './InventoryBell.vue'
import InventoryList from './InventoryList.vue'
import StockDialog from './StockDialog.vue'

vi.mock('../api/inventory.api', async (original) => ({
  ...(await original<typeof import('../api/inventory.api')>()),
  inventoryApi: { restock: vi.fn(), adjust: vi.fn(), setMinimum: vi.fn(), alerts: vi.fn(), movements: vi.fn() },
}))
vi.mock('@/features/plans/api/plans.api', async (original) => ({
  ...(await original<typeof import('@/features/plans/api/plans.api')>()),
  plansApi: { list: vi.fn().mockResolvedValue([]), mine: vi.fn() },
}))
vi.mock('@/features/store/api/store.api', () => ({ storeApi: { mine: vi.fn().mockResolvedValue({ id: 's-1' }) } }))

const item = (overrides: Partial<InventoryItem> = {}): InventoryItem => ({
  productId: 'p-1',
  name: 'Torta de chocolate',
  sku: 'PAS-001',
  imageUrl: null,
  published: true,
  stock: { current: 3, minimum: 5, status: 'stock_bajo' },
  updatedAt: '2026-12-18T12:00:00.000Z',
  ...overrides,
})

async function plugins(queryClient: QueryClient = createQueryClient()): Promise<(Plugin | [Plugin, ...unknown[]])[]> {
  return [await createTestRouter('/productos'), [VueQueryPlugin, { queryClient }]]
}

afterEach(() => vi.clearAllMocks())

describe('InventoryList (alcance 2)', () => {
  it('muestra el estado, "Reponer urgente" en agotados y acciones con nombre accesible', async () => {
    const items = [item({ productId: 'p-0', name: 'Sopaipillas', stock: { current: 0, minimum: 20, status: 'agotado' } }), item(), item({ productId: 'p-2', name: 'Marraqueta', stock: { current: 45, minimum: 20, status: 'disponible' }, published: false })]
    const wrapper = mount(InventoryList, { props: { items }, global: { plugins: await plugins() } })

    expect(wrapper.find('table caption').text()).toContain('Stock de tus productos')
    expect(wrapper.findAll('button[aria-label="Reponer urgente Sopaipillas"]')).toHaveLength(2)
    expect(wrapper.findAll('button[aria-label="Reponer Torta de chocolate"]')).toHaveLength(2)
    expect(wrapper.findAll('button[aria-label="Reponer Marraqueta"]')).toHaveLength(0)
    expect(wrapper.text()).toContain('Oculto')
    expect(wrapper.text()).toContain('Normal')

    await wrapper.get('button[aria-label="Reponer Torta de chocolate"]').trigger('click')
    await wrapper.get('button[aria-label="Actualizar stock de Marraqueta"]').trigger('click')
    expect(wrapper.emitted('open')).toEqual([
      [items[1], 'reponer'],
      [items[2], 'corregir'],
    ])
  })
})

describe('StockDialog (decisión 1.a)', () => {
  const mountDialog = async (initialTab: 'reponer' | 'corregir' | 'historial' = 'reponer') => {
    const wrapper = mount(StockDialog, { props: { item: null, initialTab, open: false }, global: { plugins: await plugins() } })
    await wrapper.setProps({ item: item(), open: true })
    await flushPromises()
    return wrapper
  }

  it('abre en la pestaña pedida y se navega con las flechas', async () => {
    const wrapper = await mountDialog('reponer')
    const tabs = wrapper.findAll('[role="tab"]')
    expect(tabs.map((tab) => tab.text())).toEqual(['Reponer', 'Corregir stock', 'Historial'])
    expect(tabs[0]?.attributes('aria-selected')).toBe('true')
    expect(tabs[1]?.attributes('tabindex')).toBe('-1')

    await tabs[0]?.trigger('keydown', { key: 'ArrowRight' })
    expect(wrapper.findAll('[role="tab"]')[1]?.attributes('aria-selected')).toBe('true')
    await wrapper.findAll('[role="tab"]')[1]?.trigger('keydown', { key: 'End' })
    expect(wrapper.findAll('[role="tab"]')[2]?.attributes('aria-selected')).toBe('true')
    await wrapper.findAll('[role="tab"]')[2]?.trigger('keydown', { key: 'ArrowRight' })
    expect(wrapper.findAll('[role="tab"]')[0]?.attributes('aria-selected')).toBe('true')
  })

  it('reponer valida en el cliente, muestra la vista previa y guarda', async () => {
    vi.mocked(inventoryApi.restock).mockResolvedValue(item({ stock: { current: 15, minimum: 5, status: 'disponible' } }))
    const wrapper = await mountDialog('reponer')
    const form = wrapper.get('[role="tabpanel"] form')

    await form.trigger('submit')
    expect(wrapper.text()).toContain('Ingresa cuántas unidades llegaron.')
    expect(inventoryApi.restock).not.toHaveBeenCalled()

    await wrapper.get('input[name="quantity"]').setValue('12')
    expect(wrapper.text()).toContain('Quedarás con 15 unidades.')
    await wrapper.get('input[name="reason"]').setValue('Horneada')
    await form.trigger('submit')
    await flushPromises()
    expect(inventoryApi.restock).toHaveBeenCalledWith('p-1', 12, 'Horneada')
    expect(wrapper.emitted('done')?.[0]).toEqual(['Stock de Torta de chocolate actualizado: 15 unidades.'])
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false])
  })

  it('corregir exige motivo, ofrece motivos frecuentes y muestra el error de la API en su campo', async () => {
    const message = 'Ya tienes 3 unidades registradas.'
    const problem = await ApiError.fromResponse(
      new Response(JSON.stringify({ status: 422, detail: message, errors: [{ path: 'stock', message, code: 'custom' }] }), {
        status: 422,
        headers: { 'content-type': 'application/problem+json' },
      }),
    )
    vi.mocked(inventoryApi.adjust).mockRejectedValue(problem)
    const wrapper = await mountDialog('corregir')
    const panel = wrapper.findAll('[role="tabpanel"]')[1]
    if (!panel) throw new Error('sin panel')

    await panel.get('input[name="stock"]').setValue('1')
    expect(wrapper.text()).toContain('Diferencia: −2 unidades.')
    await panel.get('form').trigger('submit')
    expect(wrapper.text()).toContain('Indica el motivo de la corrección')

    await panel.get('button[aria-pressed="false"]').trigger('click')
    expect((panel.get('input[name="adjustReason"]').element as HTMLInputElement).value).toBe('Conteo')
    await panel.get('form').trigger('submit')
    await flushPromises()
    expect(inventoryApi.adjust).toHaveBeenCalledWith('p-1', 1, 'Conteo')
    expect(panel.text()).toContain('Ya tienes 3 unidades registradas.')
    expect(wrapper.emitted('done')).toBeUndefined()
  })

  it('el mínimo se guarda sin cerrar el diálogo y recalcula el estado', async () => {
    vi.mocked(inventoryApi.setMinimum).mockResolvedValue(item({ stock: { current: 3, minimum: 2, status: 'disponible' } }))
    const wrapper = await mountDialog()
    await wrapper.get('input[name="minimumStock"]').setValue('2')
    await wrapper.get('form:has(input[name="minimumStock"])').trigger('submit')
    await flushPromises()
    expect(inventoryApi.setMinimum).toHaveBeenCalledWith('p-1', 2)
    expect(wrapper.text()).toContain('Mínimo guardado: 2.')
    expect(wrapper.text()).toContain('Normal')
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })
})

describe('InventoryBell (decisión 2.a; avisos del plan en 4A-1)', () => {
  const subscription = (notice: MySubscription['notice']): MySubscription => ({
    plan: { code: 'gratuito', name: 'Plan Gratuito', monthlyPriceClp: 0, productLimit: 100, advancedReports: false },
    subscription: { status: 'activa', startsAt: '2026-12-20T03:00:00.000Z', endsAt: null, lastDay: null, daysLeft: null },
    notice,
  })

  async function mountBell(alerts: { lowStock: number; outOfStock: number; total: number }, mine = subscription(null)) {
    vi.mocked(inventoryApi.alerts).mockResolvedValue(alerts)
    vi.mocked(plansApi.mine).mockResolvedValue(mine)
    const queryClient = createQueryClient()
    queryClient.setQueryData(MY_STORE_KEY, { id: 's-1' })
    queryClient.setQueryData(INVENTORY_ALERTS_KEY, alerts)
    queryClient.setQueryData(MY_SUBSCRIPTION_KEY, mine)
    const router = await createTestRouter('/productos')
    router.addRoute({ path: '/cuenta', name: 'cuenta', component: { render: () => null } })
    const wrapper = mount(InventoryBell, {
      global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
      attachTo: document.body,
    })
    await flushPromises()
    return wrapper
  }

  it('muestra el total y el panel lleva a cada filtro; Escape lo cierra y devuelve el foco', async () => {
    const wrapper = await mountBell({ lowStock: 1, outOfStock: 2, total: 3 })
    const button = wrapper.get('button[aria-label="Avisos: 3"]')
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(button.text()).toBe('3')

    await button.trigger('click')
    expect(button.attributes('aria-expanded')).toBe('true')
    const links = wrapper.findAll('a')
    expect(links.map((link) => [link.text(), link.attributes('href')])).toEqual([
      ['2 agotados', '/inventario?estado=agotado'],
      ['1 con stock bajo', '/inventario?estado=stock_bajo'],
    ])

    await wrapper.get('[role="region"]').trigger('keydown', { key: 'Escape' })
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button.element)
    wrapper.unmount()
  })

  it('sin alertas: sin número y "Todo tu stock está en orden"', async () => {
    const wrapper = await mountBell({ lowStock: 0, outOfStock: 0, total: 0 })
    const button = wrapper.get('button[aria-label="Avisos: 0"]')
    expect(button.text()).toBe('')
    await button.trigger('click')
    expect(wrapper.text()).toContain('Todo tu stock está en orden.')
    expect(wrapper.find('[data-bell-plan]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('el aviso del plan suma al número y lleva a "Mi plan"', async () => {
    const wrapper = await mountBell(
      { lowStock: 1, outOfStock: 0, total: 1 },
      subscription({ kind: 'expired', lastDay: '2027-01-20', planName: 'Plan Emprendedor' }),
    )
    const button = wrapper.get('button[aria-label="Avisos: 2"]')
    await button.trigger('click')
    const plan = wrapper.get('[data-bell-plan]')
    expect(plan.text()).toBe('Tu Plan Emprendedor venció el 20 de enero: volviste al Plan Gratuito')
    expect(plan.attributes('href')).toBe('/cuenta#mi-plan')
    expect(wrapper.get('[role="region"]').attributes('aria-label')).toBe('Avisos')
    expect(wrapper.text()).toContain('1 con stock bajo')
    wrapper.unmount()
  })
})

describe('AlertSettingsDialog (decisión 3.a de 2B-2)', () => {
  const problem = (status: number, detail: string) =>
    ApiError.fromResponse(
      new Response(JSON.stringify({ status, detail }), { status, headers: { 'content-type': 'application/problem+json' } }),
    )

  it('sin productos lo dice y se llena cuando llega la lista', async () => {
    const wrapper = mount(AlertSettingsDialog, { props: { items: [], open: false }, global: { plugins: await plugins() } })
    await wrapper.setProps({ open: true })
    await flushPromises()
    expect(wrapper.text()).toContain('No hay productos en esta vista.')
    await wrapper.setProps({ items: [item()] })
    expect(wrapper.find('label[for="minimo-p-1"]').text()).toBe('Mínimo de Torta de chocolate')
  })

  it('valida el mínimo, lo guarda fila por fila y muestra los errores', async () => {
    vi.mocked(inventoryApi.setMinimum)
      .mockResolvedValueOnce(item({ stock: { current: 3, minimum: 8, status: 'stock_bajo' } }))
      .mockRejectedValueOnce(await problem(422, 'El mínimo no es válido.'))
      .mockRejectedValueOnce(await problem(503, 'Caído'))
    const wrapper = mount(AlertSettingsDialog, { props: { items: [item()], open: false }, global: { plugins: await plugins() } })
    await wrapper.setProps({ open: true })
    await flushPromises()
    const input = wrapper.get('#minimo-p-1')
    expect((input.element as HTMLInputElement).value).toBe('5')

    await input.setValue('')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.text()).toContain('Ingresa el stock mínimo (puede ser 0).')
    expect(input.attributes('aria-invalid')).toBe('true')

    await input.setValue('8')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(inventoryApi.setMinimum).toHaveBeenCalledWith('p-1', 8)
    expect(wrapper.text()).toContain('Guardado')

    await input.setValue('9')
    expect(wrapper.text()).not.toContain('Guardado')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('El mínimo no es válido.')

    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('No pudimos guardar. Intenta nuevamente.')
  })
})
