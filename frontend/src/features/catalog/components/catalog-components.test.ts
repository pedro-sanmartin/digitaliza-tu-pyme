import { VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Plugin } from 'vue'
import { ApiError } from '@/app/http'
import { createQueryClient } from '@/app/query'
import { createTestRouter } from '@/shared/testing/router'
import { catalogApi, type ProductListItem } from '../api/catalog.api'
import DeleteProductDialog from './DeleteProductDialog.vue'
import PlanUsage from './PlanUsage.vue'
import ProductCard from './ProductCard.vue'

vi.mock('../api/catalog.api', async (original) => ({
  ...(await original<typeof import('../api/catalog.api')>()),
  catalogApi: { remove: vi.fn(), update: vi.fn() },
}))

const product = (overrides: Partial<ProductListItem> = {}): ProductListItem => ({
  id: 'p-1',
  name: 'Torta de chocolate',
  sku: null,
  priceClp: 12000,
  imageUrl: null,
  published: true,
  category: { id: 3, name: 'Pastelería' },
  stock: { current: 3, minimum: 5, status: 'stock_bajo' },
  soldLast30Days: 0,
  ...overrides,
})

async function plugins(): Promise<(Plugin | [Plugin, ...unknown[]])[]> {
  const router = await createTestRouter()
  router.addRoute({ path: '/productos/:id', name: 'producto-editar', component: { render: () => null } })
  return [router, [VueQueryPlugin, { queryClient: createQueryClient() }]]
}

afterEach(() => vi.clearAllMocks())

describe('ProductCard (criterio 1)', () => {
  it('muestra estado, precio, categoría y acciones con nombre accesible', async () => {
    const wrapper = mount(ProductCard, { props: { product: product() }, global: { plugins: await plugins() } })
    expect(wrapper.text()).toContain('Stock bajo: 3')
    expect(wrapper.text()).toContain('$12.000')
    expect(wrapper.text()).toContain('Pastelería')
    expect(wrapper.text()).toContain('Sin foto')
    expect(wrapper.get('a[aria-label="Editar Torta de chocolate"]').attributes('href')).toBe('/productos/p-1')
    await wrapper.get('button[aria-label="Eliminar Torta de chocolate"]').trigger('click')
    expect(wrapper.emitted('delete')?.[0]).toEqual([product()])
  })

  it('marca los productos ocultos y usa la foto con su nombre como texto alternativo', async () => {
    const wrapper = mount(ProductCard, {
      props: { product: product({ published: false, imageUrl: 'https://res.cloudinary.com/x.png', stock: { current: 0, minimum: 0, status: 'agotado' } }) },
      global: { plugins: await plugins() },
    })
    expect(wrapper.text()).toContain('Oculto')
    expect(wrapper.text()).toContain('Agotado')
    expect(wrapper.get('img').attributes('alt')).toBe('Torta de chocolate')
  })
})

describe('PlanUsage (criterio 6)', () => {
  it('muestra "N de 100" con la barra y avisa en el límite', async () => {
    const wrapper = mount(PlanUsage, { props: { usage: { used: 24, limit: 100, planName: 'Plan Gratuito' } } })
    expect(wrapper.text()).toContain('24 de 100 productos usados')
    expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('24')
    expect(wrapper.find('#plan-limit-reached').exists()).toBe(false)
    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('upgrade')).toHaveLength(1)

    await wrapper.setProps({ usage: { used: 100, limit: 100, planName: 'Plan Gratuito' } })
    expect(wrapper.get('#plan-limit-reached').text()).toContain('Llegaste al límite de tu Plan Gratuito')
  })

  it('sin límite muestra solo la cantidad', () => {
    const wrapper = mount(PlanUsage, { props: { usage: { used: 1, limit: null, planName: 'Plan Emprendedor' } } })
    expect(wrapper.text()).toContain('1 producto')
    expect(wrapper.find('[role="progressbar"]').exists()).toBe(false)
  })
})

describe('DeleteProductDialog (criterio 4)', () => {
  const mountDialog = async (item = product()) =>
    mount(DeleteProductDialog, { props: { product: item, open: true }, global: { plugins: await plugins() } })
  const conflict = () =>
    ApiError.fromResponse(
      new Response(JSON.stringify({ status: 409, detail: 'Este producto tiene ventas' }), {
        status: 409,
        headers: { 'content-type': 'application/problem+json' },
      }),
    )

  it('confirma y elimina', async () => {
    vi.mocked(catalogApi.remove).mockResolvedValue(undefined)
    const wrapper = await mountDialog()
    await flushPromises()
    expect(wrapper.text()).toContain('¿Eliminar "Torta de chocolate"?')
    await wrapper.findAll('button').find((button) => button.text() === 'Eliminar')?.trigger('click')
    await flushPromises()
    expect(catalogApi.remove).toHaveBeenCalledWith('p-1')
    expect(wrapper.emitted('done')?.[0]).toEqual(['Eliminaste "Torta de chocolate".'])
  })

  it('con ventas ofrece ocultarlo de la vitrina', async () => {
    vi.mocked(catalogApi.remove).mockRejectedValue(await conflict())
    vi.mocked(catalogApi.update).mockResolvedValue({} as never)
    const wrapper = await mountDialog()
    await flushPromises()
    await wrapper.findAll('button').find((button) => button.text() === 'Eliminar')?.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Este producto tiene ventas')
    await wrapper.findAll('button').find((button) => button.text() === 'Ocultar de mi vitrina')?.trigger('click')
    await flushPromises()
    expect(catalogApi.update).toHaveBeenCalledWith('p-1', { published: false })
    expect(wrapper.emitted('done')?.[0]).toEqual(['"Torta de chocolate" quedó oculto de tu vitrina.'])
  })

  it('si ya está oculto, solo informa', async () => {
    vi.mocked(catalogApi.remove).mockRejectedValue(await conflict())
    const wrapper = await mountDialog(product({ published: false }))
    await flushPromises()
    await wrapper.findAll('button').find((button) => button.text() === 'Eliminar')?.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Ya está oculto de tu vitrina')
    expect(wrapper.findAll('button').some((button) => button.text() === 'Ocultar de mi vitrina')).toBe(false)
  })
})
