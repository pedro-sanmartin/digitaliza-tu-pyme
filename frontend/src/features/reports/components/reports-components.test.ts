import { VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/app/http'
import { createQueryClient } from '@/app/query'
import type { Store } from '@/features/store'
import { createTestRouter } from '@/shared/testing/router'
import { SalesBarChart } from '@/shared/ui'
import { reportsApi, type SalesReport } from '../api/reports.api'
import ReportsPage from '../pages/ReportsPage.vue'
import ChannelsCard from './ChannelsCard.vue'
import PeriodSelector from './PeriodSelector.vue'
import ReportActions from './ReportActions.vue'
import TopProductsCard from './TopProductsCard.vue'

vi.mock('../api/reports.api', async (original) => ({
  ...(await original<typeof import('../api/reports.api')>()),
  reportsApi: { sales: vi.fn(), exportCsv: vi.fn() },
}))
const mine = vi.fn()
vi.mock('@/features/store/api/store.api', () => ({ storeApi: { mine: () => mine() } }))

const store = (): Store => ({
  id: 's-1',
  name: 'Panadería Doña Rosa',
  slug: 'panaderia-dona-rosa',
  category: { code: 'panaderia', label: 'Panadería y pastelería' },
  whatsapp: '+56912345678',
  primaryColor: null,
  secondaryColor: null,
  paymentMethods: ['efectivo'],
  plan: { code: 'emprendedor', name: 'Plan Emprendedor', productLimit: null },
  products: { total: 6, published: 6 },
  onboardingStatus: 'completo',
  onboardingStep: null,
  activated: true,
})

const days = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']

const report = (overrides: Partial<SalesReport> = {}): SalesReport => ({
  period: { key: '7d', from: '2026-12-14', to: '2026-12-20', days: 7 },
  plan: { name: 'Plan Emprendedor', advancedReports: true },
  summary: { salesClp: 335_400, orders: 41, averageTicketClp: 8_180, topProduct: { name: 'Marraqueta', units: 100 } },
  series: {
    granularity: 'day',
    points: days.map((date, index) => ({ start: date, end: date, totalClp: (index + 1) * 10_000, orders: index + 1 })),
  },
  topProducts: [
    { productId: 'p-1', name: 'Marraqueta', units: 100, totalClp: 150_000 },
    { productId: 'p-2', name: 'Empanada de pino', units: 20, totalClp: 44_000 },
  ],
  comparison: { from: '2026-12-07', to: '2026-12-13', salesClp: 241_000, changePercent: 39 },
  channels: [
    { channel: 'tienda_fisica', orders: 27, totalClp: 208_700, percent: 62 },
    { channel: 'web', orders: 9, totalClp: 85_300, percent: 26 },
    { channel: 'whatsapp', orders: 5, totalClp: 41_400, percent: 12 },
  ],
  ...overrides,
})

const problem = (status: number, detail: string): Promise<ApiError> =>
  ApiError.fromResponse(
    new Response(JSON.stringify({ status, detail }), { status, headers: { 'content-type': 'application/problem+json' } }),
  )

const freeReport = (): SalesReport =>
  report({ plan: { name: 'Plan Gratuito', advancedReports: false }, comparison: null, channels: null })

afterEach(() => {
  vi.clearAllMocks()
  document.body.innerHTML = ''
})

describe('PeriodSelector (decisión 1, criterio 1)', () => {
  const props = { request: { period: '7d' as const }, advanced: true, today: '2026-12-20', serverErrors: {} }

  it('marca el período actual y emite el nuevo', async () => {
    const wrapper = mount(PeriodSelector, { props })
    expect(wrapper.get('[data-period="7d"]').attributes('aria-pressed')).toBe('true')
    await wrapper.get('[data-period="30d"]').trigger('click')
    expect(wrapper.emitted('select')).toEqual([[{ period: '30d' }]])
  })

  it('en el plan gratuito los avanzados llevan candado y piden el aviso del plan (criterio 5)', async () => {
    const wrapper = mount(PeriodSelector, { props: { ...props, advanced: false } })
    expect(wrapper.get('[data-period="7d"]').text()).toBe('7 días')
    expect(wrapper.get('[data-period="7d"]').attributes('aria-label')).toBeUndefined()
    expect(wrapper.get('[data-period="30d"]').attributes('aria-label')).toBe('30 días, disponible en el Plan Emprendedor')
    await wrapper.get('[data-period="month"]').trigger('click')
    expect(wrapper.emitted('locked')).toHaveLength(1)
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  it('el personalizado valida las fechas antes de emitir', async () => {
    const wrapper = mount(PeriodSelector, { props, attachTo: document.body })
    await wrapper.get('[data-period="custom"]').trigger('click')
    const [from, to] = wrapper.findAll('input[type="date"]')
    await from?.setValue('2026-12-20')
    await to?.setValue('2026-12-01')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.text()).toContain('La fecha de término debe ser igual o posterior a la de inicio.')
    expect(wrapper.emitted('select')).toBeUndefined()

    await from?.setValue('2026-12-01')
    await to?.setValue('2026-12-20')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('select')).toEqual([[{ period: 'custom', from: '2026-12-01', to: '2026-12-20' }]])
  })

  it('muestra los errores del servidor en su campo', async () => {
    const wrapper = mount(PeriodSelector, {
      props: {
        ...props,
        request: { period: 'custom', from: '2026-12-01', to: '2026-12-25' },
        serverErrors: { to: 'La fecha de término no puede ser posterior a hoy.' },
      },
    })
    expect(wrapper.text()).toContain('La fecha de término no puede ser posterior a hoy.')
  })
})

describe('SalesBarChart (decisión 2)', () => {
  it('barras decorativas y una tabla accesible con el encabezado del período', () => {
    const wrapper = mount(SalesBarChart, {
      props: {
        bars: [
          { key: 'a', label: '7–13 dic', longLabel: 'Del 7 al 13 de diciembre de 2026', totalClp: 20_000, orders: 2 },
          { key: 'b', label: '14–20 dic', longLabel: 'Del 14 al 20 de diciembre de 2026', totalClp: 40_000, orders: 1 },
        ],
        caption: 'Ventas del 7 al 20 de diciembre de 2026',
        emptyText: 'Sin ventas',
        periodHeader: 'Semana',
      },
    })
    expect(wrapper.get('[data-bar-chart]').attributes('aria-hidden')).toBe('true')
    expect(wrapper.findAll('[data-bar]').map((bar) => bar.attributes('style'))).toEqual(['height: 50%;', 'height: 100%;'])
    expect(wrapper.get('caption').text()).toBe('Ventas del 7 al 20 de diciembre de 2026')
    expect(wrapper.get('thead').text()).toContain('Semana')
    expect(wrapper.findAll('tbody tr')[1]?.text()).toContain('1 pedido')
    expect(wrapper.get('tfoot').text()).toContain('$60.000')
  })
})

describe('TopProductsCard y ChannelsCard (criterios 3 y 4)', () => {
  it('ranking con nombre completo, unidades y monto', () => {
    const wrapper = mount(TopProductsCard, { props: { products: report().topProducts } })
    const items = wrapper.findAll('[data-top-product]')
    expect(items).toHaveLength(2)
    expect(items[1]?.text()).toContain('Empanada de pino')
    expect(items[1]?.text()).toContain('20 unidades · $44.000')
  })

  it('ranking vacío lo dice', () => {
    expect(mount(TopProductsCard, { props: { products: [] } }).text()).toContain('Todavía no vendes productos')
  })

  it('canales: dona decorativa y la leyenda con monto, pedidos y porcentaje', () => {
    const wrapper = mount(ChannelsCard, { props: { channels: report().channels } })
    expect(wrapper.get('[data-donut]').attributes('aria-hidden')).toBe('true')
    const web = wrapper.get('[data-channel="web"]').text()
    expect(web).toContain('Vitrina web')
    expect(web).toContain('$85.300 · 9 pedidos')
    expect(web).toContain('26 %')
  })

  it('canales en el plan gratuito: bloqueado con "Conocer el plan" (decisión 3)', async () => {
    const wrapper = mount(ChannelsCard, { props: { channels: null } })
    expect(wrapper.find('[data-donut]').exists()).toBe(false)
    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('discover')).toHaveLength(1)
  })
})

describe('ReportActions (decisión 4)', () => {
  it('con el Plan Emprendedor descarga; imprimir y compartir para todos', async () => {
    const wrapper = mount(ReportActions, { props: { advanced: true, exporting: false, shareHref: 'https://wa.me/?text=x' } })
    const buttons = wrapper.findAll('button')
    await buttons[0]?.trigger('click')
    await buttons[1]?.trigger('click')
    expect(wrapper.emitted('download')).toHaveLength(1)
    expect(wrapper.emitted('print')).toHaveLength(1)
    expect(wrapper.get('a').attributes('href')).toBe('https://wa.me/?text=x')
  })

  it('en el plan gratuito el CSV lleva candado y pide el aviso del plan', async () => {
    const wrapper = mount(ReportActions, { props: { advanced: false, exporting: false, shareHref: null } })
    const csv = wrapper.get('button')
    expect(csv.attributes('aria-label')).toBe('Descargar Excel (CSV), disponible en el Plan Emprendedor')
    await csv.trigger('click')
    expect(wrapper.emitted('locked')).toHaveLength(1)
    expect(wrapper.emitted('download')).toBeUndefined()
    expect(wrapper.find('a').exists()).toBe(false)
  })
})

describe('ReportsPage', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mine.mockResolvedValue(store())
  })

  async function mountPage(path = '/reportes') {
    const router = await createTestRouter(path)
    const wrapper = mount(ReportsPage, {
      global: { plugins: [router, [VueQueryPlugin, { queryClient: createQueryClient() }]] },
      attachTo: document.body,
    })
    await flushPromises()
    return { wrapper, router }
  }

  it('Plan Emprendedor: indicadores, gráfico, ranking, canales y comparación (criterios 2–4)', async () => {
    vi.mocked(reportsApi.sales).mockResolvedValue(report())
    const { wrapper } = await mountPage()
    expect(reportsApi.sales).toHaveBeenCalledWith({ period: '7d' })
    expect(wrapper.get('[data-range]').text()).toBe('Del 14 al 20 de diciembre de 2026')
    expect(wrapper.text()).toContain('$335.400')
    expect(wrapper.text()).toContain('vs. período anterior')
    expect(wrapper.findAll('[data-bar]')).toHaveLength(7)
    expect(wrapper.find('[data-donut]').exists()).toBe(true)
    expect(wrapper.find('[data-locked]').exists()).toBe(false)
    expect(decodeURIComponent(wrapper.get('a[href^="https://wa.me"]').attributes('href') ?? '')).toContain(
      'Resumen de ventas de Panadería Doña Rosa',
    )
  })

  it('cambiar de período lo deja en la URL', async () => {
    vi.mocked(reportsApi.sales).mockResolvedValue(report())
    const { wrapper, router } = await mountPage()
    await wrapper.get('[data-period="30d"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ periodo: '30d' })
    expect(reportsApi.sales).toHaveBeenLastCalledWith({ period: '30d' })
  })

  it('plan gratuito: candados y el aviso del plan (criterio 5)', async () => {
    vi.mocked(reportsApi.sales).mockResolvedValue(freeReport())
    const { wrapper } = await mountPage()
    expect(wrapper.get('[data-locked]').text()).toContain('Comparación en el Plan Emprendedor')
    expect(wrapper.find('[data-donut]').exists()).toBe(false)
    await wrapper.get('[data-period="30d"]').trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('El Plan Emprendedor llega muy pronto')
  })

  it('una URL de un período del Plan Emprendedor en el plan gratuito vuelve a 7 días con un aviso', async () => {
    vi.mocked(reportsApi.sales).mockImplementation(async (request) => {
      if (request.period !== '7d') throw await problem(403, 'Los reportes avanzados son parte del Plan Emprendedor.')
      return freeReport()
    })
    const { wrapper, router } = await mountPage('/reportes?periodo=30d')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({})
    expect(wrapper.get('[data-report-notice]').text()).toBe(
      '30 días es parte del Plan Emprendedor: te mostramos los últimos 7 días.',
    )
    expect(wrapper.text()).toContain('$335.400')
  })

  it('un rango inválido en la URL se corrige en el formulario sin pedirlo a la API', async () => {
    const { wrapper } = await mountPage('/reportes?periodo=personalizado&desde=2026-12-20&hasta=2026-12-01')
    expect(reportsApi.sales).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('La fecha de término debe ser igual o posterior a la de inicio.')
    expect(wrapper.text()).toContain('Revisa las fechas del período para ver el reporte.')
  })

  it('descarga el CSV con el nombre del servidor (criterio 6)', async () => {
    vi.mocked(reportsApi.sales).mockResolvedValue(report())
    vi.mocked(reportsApi.exportCsv).mockResolvedValue({ blob: new Blob(['x']), filename: 'ventas.csv' })
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    const { wrapper } = await mountPage()
    const csv = wrapper.findAll('button').find((button) => button.text() === 'Descargar Excel (CSV)')
    await csv?.trigger('click')
    await flushPromises()
    expect(reportsApi.exportCsv).toHaveBeenCalledWith({ period: '7d' })
    expect(click).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-report-notice]').text()).toBe('Descargaste ventas.csv.')
  })

  it('si falla la carga ofrece reintentar', async () => {
    vi.mocked(reportsApi.sales).mockRejectedValue(await problem(404, 'No encontramos tu tienda.'))
    const { wrapper } = await mountPage()
    await flushPromises()
    expect(wrapper.text()).toContain('No pudimos cargar tu reporte')
  })
})
