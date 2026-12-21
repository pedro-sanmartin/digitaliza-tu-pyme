import { VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/app/http'
import { createQueryClient } from '@/app/query'
import { createTestRouter } from '@/shared/testing/router'
import UpgradeDialog from '@/features/catalog/components/UpgradeDialog.vue'
import PlanDialog from '@/features/reports/components/PlanDialog.vue'
import { plansApi, type MySubscription, type Plan } from '../api/plans.api'
import MyPlanCard from './MyPlanCard.vue'

vi.mock('../api/plans.api', async (original) => ({
  ...(await original<typeof import('../api/plans.api')>()),
  plansApi: { list: vi.fn(), mine: vi.fn() },
}))

const FREE: Plan = { code: 'gratuito', name: 'Plan Gratuito', monthlyPriceClp: 0, productLimit: 100, advancedReports: false }
const ADVANCED: Plan = { code: 'emprendedor', name: 'Plan Emprendedor', monthlyPriceClp: 9990, productLimit: null, advancedReports: true }

const mine = (overrides: Partial<MySubscription> = {}): MySubscription => ({
  plan: FREE,
  subscription: { status: 'activa', startsAt: '2026-12-20T15:00:00.000Z', endsAt: null, lastDay: null, daysLeft: null },
  notice: null,
  ...overrides,
})

async function mountWith<T>(component: T, props: Record<string, unknown> = {}) {
  const wrapper = mount(component as never, {
    props: props as never,
    global: { plugins: [await createTestRouter('/'), [VueQueryPlugin, { queryClient: createQueryClient() }]] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

afterEach(() => {
  vi.clearAllMocks()
  document.body.innerHTML = ''
})

describe('MyPlanCard (criterio 7)', () => {
  it('plan gratuito: precio, sin término, lo que incluye y lo que suma el Plan Emprendedor', async () => {
    vi.mocked(plansApi.mine).mockResolvedValue(mine())
    vi.mocked(plansApi.list).mockResolvedValue([FREE, ADVANCED])
    const wrapper = await mountWith(MyPlanCard)
    expect(wrapper.get('[data-plan="current"]').text()).toBe('Plan GratuitoGratis')
    expect(wrapper.get('[data-plan-validity]').text()).toBe('Sin fecha de término')
    expect(wrapper.text()).toContain('Hasta 100 productos en tu catálogo')
    const upgrade = wrapper.get('[data-plan="upgrade"]').text()
    expect(upgrade).toContain('Plan Emprendedor · $9.990 al mes')
    expect(upgrade).not.toContain('Muy pronto')
    expect(wrapper.find('[data-plan-notice]').exists()).toBe(false)
  })

  it('Plan Emprendedor por vencer: vigencia, aviso y sin "lo que suma"', async () => {
    vi.mocked(plansApi.mine).mockResolvedValue(
      mine({
        plan: ADVANCED,
        subscription: { status: 'activa', startsAt: '2026-12-20T15:00:00.000Z', endsAt: '2027-01-21T03:00:00.000Z', lastDay: '2027-01-20', daysLeft: 2 },
        notice: { kind: 'expiring', lastDay: '2027-01-20', daysLeft: 2 },
      }),
    )
    vi.mocked(plansApi.list).mockResolvedValue([FREE, ADVANCED])
    const wrapper = await mountWith(MyPlanCard)
    expect(wrapper.get('[data-plan-validity]').text()).toBe('Vigente hasta el 20 de enero de 2027 · quedan 2 días')
    expect(wrapper.get('[data-plan-notice]').text()).toBe('Tu Plan Emprendedor vence en 2 días (20 de enero).')
    expect(wrapper.find('[data-plan="upgrade"]').exists()).toBe(false)
  })

  it('vencido: explica qué pasó con los productos', async () => {
    vi.mocked(plansApi.mine).mockResolvedValue(mine({ notice: { kind: 'expired', lastDay: '2027-01-20', planName: 'Plan Emprendedor' } }))
    vi.mocked(plansApi.list).mockResolvedValue([FREE, ADVANCED])
    const wrapper = await mountWith(MyPlanCard)
    const notice = wrapper.get('[data-plan-notice]').text()
    expect(notice).toContain('Tu Plan Emprendedor venció el 20 de enero: volviste al Plan Gratuito.')
    expect(notice).toContain('si tenías más de 100 publicados, quedaron visibles los más vendidos')
  })

  it('si falla, ofrece reintentar', async () => {
    vi.mocked(plansApi.mine).mockRejectedValue(
      await ApiError.fromResponse(new Response(JSON.stringify({ status: 404, detail: 'x' }), { status: 404, headers: { 'content-type': 'application/problem+json' } })),
    )
    vi.mocked(plansApi.list).mockResolvedValue([FREE, ADVANCED])
    const wrapper = await mountWith(MyPlanCard)
    expect(wrapper.text()).toContain('No pudimos cargar tu plan')
  })
})

describe('avisos de plan con el precio de la API (decisión 5)', () => {
  it('"Mejorar plan" muestra el precio del Plan Emprendedor', async () => {
    vi.mocked(plansApi.list).mockResolvedValue([FREE, ADVANCED])
    await mountWith(UpgradeDialog, { open: true })
    expect(document.body.querySelector('[data-plan-price]')?.textContent?.trim()).toBe(
      'El Plan Emprendedor no tiene límite de productos y cuesta $9.990 al mes.',
    )
    // Spec 4B-1, decisión 5: sin "muy pronto"; "Ver mi plan" lleva a pagar.
    expect(document.body.textContent).not.toMatch(/muy pronto/i)
    expect(document.body.querySelector('a[href="/cuenta#mi-plan"]')?.textContent?.trim()).toBe('Ver mi plan')
  })

  it('"Conocer el plan" lista los beneficios y el precio', async () => {
    vi.mocked(plansApi.list).mockResolvedValue([FREE, ADVANCED])
    await mountWith(PlanDialog, { open: true })
    expect(document.body.textContent).toContain('Ventas por canal: tienda física, vitrina web y WhatsApp')
    expect(document.body.querySelector('[data-plan-price]')?.textContent?.trim()).toBe('$9.990 al mes')
    expect(document.body.textContent).not.toMatch(/muy pronto/i)
    expect(document.body.querySelector('a[href="/cuenta#mi-plan"]')?.textContent?.trim()).toBe('Ver mi plan')
  })
})
