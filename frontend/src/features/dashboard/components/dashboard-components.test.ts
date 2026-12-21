import { VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '@/app/query'
import type { Store } from '@/features/store'
import { createTestRouter } from '@/shared/testing/router'
import { dashboardApi, type Dashboard, type DashboardDay, type DashboardOrder } from '../api/dashboard.api'
import DashboardPage from '../pages/DashboardPage.vue'
import RecentOrders from './RecentOrders.vue'
import WeekSalesChart from './WeekSalesChart.vue'

vi.mock('../api/dashboard.api', async (original) => ({
  ...(await original<typeof import('../api/dashboard.api')>()),
  dashboardApi: { get: vi.fn() },
}))
const mine = vi.fn()
vi.mock('@/features/store/api/store.api', () => ({ storeApi: { mine: () => mine() } }))

const store = (overrides: Partial<Store> = {}): Store => ({
  id: 's-1',
  name: 'Panadería Doña Rosa',
  slug: 'panaderia-dona-rosa',
  category: { code: 'panaderia', label: 'Panadería y pastelería' },
  whatsapp: '+56912345678',
  primaryColor: null,
  secondaryColor: null,
  paymentMethods: ['efectivo'],
  plan: { code: 'gratuito', name: 'Plan Gratuito', productLimit: 100 },
  products: { total: 24, published: 20 },
  onboardingStatus: 'completo',
  onboardingStep: null,
  activated: true,
  ...overrides,
})

const week = (totals: number[]): DashboardDay[] =>
  totals.map((totalClp, index) => ({ date: `2026-12-${String(12 + index).padStart(2, '0')}`, totalClp, orders: totalClp > 0 ? 2 : 0 }))

const order = (overrides: Partial<DashboardOrder> = {}): DashboardOrder => ({
  id: 'o-1',
  orderCode: 'PED-1024', // sin "#": check-tokens lo leería como color hex
  customerName: 'Juan Pérez',
  totalClp: 12_000,
  status: 'nuevo',
  createdAt: '2026-12-18T15:30:00.000Z',
  itemCount: 1,
  firstItem: { name: 'Marraqueta', quantity: 2 },
  ...overrides,
})

const summary = (overrides: Partial<Dashboard> = {}): Dashboard => ({
  sales: { todayClp: 48_500, comparisonClp: 43_300, changePercent: 12 },
  pendingOrders: 7,
  products: { used: 24, limit: 100, planName: 'Plan Gratuito' },
  stockAlerts: { lowStock: 2, outOfStock: 1, total: 3 },
  week: week([10_000, 0, 25_000, 50_000, 0, 5_000, 48_500]),
  recentOrders: [order()],
  ...overrides,
})

async function routerFor() {
  const router = await createTestRouter('/')
  router.addRoute({ path: '/productos/nuevo', name: 'producto-nuevo', component: { render: () => null } })
  router.addRoute({ path: '/onboarding', name: 'onboarding', component: { render: () => null } })
  return router
}

afterEach(() => vi.clearAllMocks())

describe('WeekSalesChart (criterio 3)', () => {
  it('7 barras con hoy destacado y una tabla accesible con día, monto y pedidos', () => {
    const wrapper = mount(WeekSalesChart, { props: { week: week([10_000, 0, 25_000, 50_000, 0, 5_000, 48_500]) } })
    expect(wrapper.get('[data-bar-chart]').attributes('aria-hidden')).toBe('true')
    const bars = wrapper.findAll('[data-bar]')
    expect(bars).toHaveLength(7)
    expect(bars[3]?.attributes('style')).toContain('height: 100%')
    expect(bars[6]?.classes()).toContain('bg-primary')
    expect(bars[1]?.attributes('style')).toBeUndefined()
    expect(wrapper.get('[data-bar-chart]').text()).toContain('Hoy')

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(7)
    expect(rows[0]?.text()).toContain('sábado 12 de diciembre')
    expect(rows[0]?.text()).toContain('$10.000')
    expect(rows[1]?.text()).toContain('Sin pedidos')
    expect(rows[6]?.text()).toContain('Hoy, viernes 18 de diciembre')
    expect(wrapper.get('tfoot').text()).toContain('$138.500')
  })

  it('sin ventas en los 7 días lo dice en vez de dibujar barras', () => {
    const wrapper = mount(WeekSalesChart, { props: { week: week([0, 0, 0, 0, 0, 0, 0]) } })
    expect(wrapper.find('[data-bar-chart]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Todavía no tienes ventas en los últimos 7 días.')
    expect(wrapper.findAll('tbody tr')).toHaveLength(7)
  })
})

describe('RecentOrders (criterio 4)', () => {
  it('cliente abreviado, resumen, monto, estado y "Ver todos"', async () => {
    const wrapper = mount(RecentOrders, {
      props: { orders: [order(), order({ id: 'o-2', customerName: 'Ana Soto', status: 'en_preparacion', itemCount: 3 })] },
      global: { plugins: [await createTestRouter('/')] },
    })
    const items = wrapper.findAll('li')
    expect(items[0]?.text()).toContain('Juan P. · 2 Marraqueta')
    expect(items[0]?.text()).toContain('$12.000')
    expect(items[0]?.text()).toContain('Nuevo')
    expect(items[1]?.text()).toContain('Ana S. · 2 Marraqueta y 2 productos más')
    expect(items[1]?.text()).toContain('En preparación')
    expect(wrapper.text()).not.toContain('Pérez')
    expect(wrapper.get('a').attributes('href')).toBe('/pedidos')
  })

  it('sin pedidos lo dice', async () => {
    const wrapper = mount(RecentOrders, { props: { orders: [] }, global: { plugins: [await createTestRouter('/')] } })
    expect(wrapper.text()).toContain('Todavía no tienes pedidos.')
  })
})

describe('DashboardPage', () => {
  beforeEach(() => setActivePinia(createPinia()))

  async function mountPage() {
    const wrapper = mount(DashboardPage, {
      global: { plugins: [await routerFor(), [VueQueryPlugin, { queryClient: createQueryClient() }]] },
      attachTo: document.body,
    })
    await flushPromises()
    return wrapper
  }

  it('cuatro indicadores, accesos rápidos y "Tu vitrina" con el onboarding completo (criterios 1, 2, 5 y 6; 3B-2 criterio 7)', async () => {
    mine.mockResolvedValue(store())
    vi.mocked(dashboardApi.get).mockResolvedValue(summary())
    const wrapper = await mountPage()

    expect(wrapper.text()).toContain('Así va tu negocio hoy')
    expect(wrapper.text()).toContain('$48.500')
    expect(wrapper.text()).toContain('Aumento de')
    expect(wrapper.text()).toContain('vs. ayer a esta hora')
    expect(wrapper.text()).toContain('de 100 disponibles')
    expect(wrapper.text()).toContain('1 agotado · 2 con stock bajo')
    expect(wrapper.text()).not.toContain('Termina de configurar')

    const links = wrapper.findAll('a')
    const href = (text: string) => links.find((link) => link.text().includes(text))?.attributes('href')
    expect(href('Pedidos pendientes')).toBe('/pedidos')
    expect(href('Alertas de stock')).toBe('/inventario?estado=stock_bajo')
    expect(href('Agregar producto')).toBe('/productos/nuevo')
    expect(href('Ver reportes')).toBe('/reportes')
    // Spec 3B-2, decisión 4: la tarjeta "Tu vitrina" reemplaza a "Compartir catálogo".
    expect(wrapper.text()).not.toContain('Compartir catálogo')
    expect(wrapper.get('#storefront-share-title').text()).toBe('Tu vitrina')
    expect(href('Ver mi vitrina')).toBe(`${window.location.origin}/t/panaderia-dona-rosa`)
    const share = links.find((link) => link.text().includes('Compartir por WhatsApp'))
    expect(share?.attributes('href')).toBe(
      `https://wa.me/?text=${encodeURIComponent(`¡Visita mi tienda Panadería Doña Rosa! ${window.location.origin}/t/panaderia-dona-rosa`)}`,
    )

    await wrapper.findAll('button').find((button) => button.text().includes('Mejorar plan'))?.trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('Más productos con el Plan Emprendedor')
    wrapper.unmount()
  })

  it('con el onboarding a medias muestra la tarjeta de configuración y no "Tu vitrina"; en el límite desactiva "Agregar producto"', async () => {
    mine.mockResolvedValue(store({ onboardingStatus: 'paso_2', onboardingStep: 2 }))
    vi.mocked(dashboardApi.get).mockResolvedValue(
      summary({ products: { used: 100, limit: 100, planName: 'Plan Gratuito' }, sales: { todayClp: 0, comparisonClp: 0, changePercent: null } }),
    )
    const wrapper = await mountPage()

    expect(wrapper.text()).toContain('Termina de configurar tu tienda (paso 2 de 4)')
    expect(wrapper.text()).not.toContain('Tu vitrina')
    expect(wrapper.text()).toContain('Sin ventas ayer a esta hora')
    const add = wrapper.findAll('button').find((button) => button.text().includes('Agregar producto'))
    expect(add?.attributes('disabled')).toBeDefined()
    expect(add?.attributes('aria-describedby')).toBe('dashboard-limit')
    expect(wrapper.get('#dashboard-limit').text()).toContain('Llegaste al límite de tu Plan Gratuito')
    wrapper.unmount()
  })

  it('si falla muestra el error y reintenta', async () => {
    mine.mockResolvedValue(store())
    vi.mocked(dashboardApi.get).mockRejectedValueOnce(new Error('sin red')).mockResolvedValue(summary())
    const wrapper = await mountPage()

    expect(wrapper.text()).toContain('No pudimos cargar tu resumen')
    await wrapper.findAll('button').find((button) => button.text().includes('Reintentar'))?.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('$48.500')
    wrapper.unmount()
  })
})
