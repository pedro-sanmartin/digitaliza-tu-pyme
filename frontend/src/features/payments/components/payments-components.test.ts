import { VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/app/http'
import { createQueryClient } from '@/app/query'
import { plansApi, type MySubscription, type Plan } from '@/features/plans'
import { createTestRouter } from '@/shared/testing/router'
import { paymentsApi, type Payment } from '../api/payments.api'
import { goToCheckout } from '../lib/payments'
import PaymentHistory from './PaymentHistory.vue'
import PaymentResult from './PaymentResult.vue'
import PlanCheckout from './PlanCheckout.vue'

vi.mock('@/features/plans/api/plans.api', async (original) => ({
  ...(await original<typeof import('@/features/plans/api/plans.api')>()),
  plansApi: { list: vi.fn(), mine: vi.fn() },
}))
vi.mock('../api/payments.api', async (original) => ({
  ...(await original<typeof import('../api/payments.api')>()),
  paymentsApi: { startWebpay: vi.fn(), startMercadoPago: vi.fn(), list: vi.fn() },
}))
vi.mock('../lib/payments', async (original) => ({
  ...(await original<typeof import('../lib/payments')>()),
  goToCheckout: vi.fn(),
}))

const FREE: Plan = { code: 'gratuito', name: 'Plan Gratuito', monthlyPriceClp: 0, productLimit: 100, advancedReports: false }
const ADVANCED: Plan = { code: 'emprendedor', name: 'Plan Emprendedor', monthlyPriceClp: 9990, productLimit: null, advancedReports: true }

const subscription = (plan: Plan, lastDay: string | null): MySubscription => ({
  plan,
  subscription: {
    status: 'activa',
    startsAt: '2026-12-21T15:00:00.000Z',
    endsAt: lastDay ? `${lastDay}T03:00:00.000Z` : null,
    lastDay,
    daysLeft: lastDay ? 30 : null,
  },
  notice: null,
})

const problem = (status: number, detail: string) =>
  ApiError.fromResponse(new Response(JSON.stringify({ status, detail }), { status, headers: { 'content-type': 'application/problem+json' } }))

async function mountWith<T>(component: T, path = '/cuenta') {
  const router = await createTestRouter(path)
  const wrapper = mount(component as never, {
    global: { plugins: [router, [VueQueryPlugin, { queryClient: createQueryClient() }]] },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router }
}

let submit: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.mocked(plansApi.list).mockResolvedValue([FREE, ADVANCED])
  submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => undefined)
})
afterEach(() => {
  vi.clearAllMocks()
  submit.mockRestore()
  document.body.innerHTML = ''
})

describe('PlanCheckout (criterio 5)', () => {
  it('plan gratuito: contratar, el total cambia con los meses y "Pagar con WebPay" va al formulario de WebPay', async () => {
    vi.mocked(plansApi.mine).mockResolvedValue(subscription(FREE, null))
    vi.mocked(paymentsApi.startWebpay).mockResolvedValue({ url: 'https://webpay.example/init', token: 'tok_1' })
    const { wrapper } = await mountWith(PlanCheckout)

    expect(wrapper.get('h3').text()).toBe('Contratar el Plan Emprendedor')
    expect(wrapper.findAll('input[type="radio"]').map((input) => input.element.parentElement?.textContent?.trim())).toEqual([
      '1 mes',
      '3 meses',
      '6 meses',
      '12 meses',
    ])
    expect(wrapper.get('[data-checkout-total]').text()).toBe('Total: $9.990 por 1 mes')
    await wrapper.get('input[value="3"]').setValue(true)
    expect(wrapper.get('[data-checkout-total]').text()).toBe('Total: $29.970 por 3 meses')
    expect(wrapper.text()).toContain('Pagos de prueba (Transbank en integración y Mercado Pago de demostración): no se cobra dinero real.')

    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(paymentsApi.startWebpay).toHaveBeenCalledWith(3)
    expect(submit).toHaveBeenCalledTimes(1)
    expect(wrapper.get('button[type="submit"]').attributes('aria-busy')).toBe('true')
  })

  it('si WebPay no responde, muestra el error del servidor y no sale de la página', async () => {
    vi.mocked(plansApi.mine).mockResolvedValue(subscription(FREE, null))
    vi.mocked(paymentsApi.startWebpay).mockRejectedValue(
      await problem(502, 'No pudimos conectar con WebPay. Intenta de nuevo en unos minutos.'),
    )
    const { wrapper } = await mountWith(PlanCheckout)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[data-checkout-error]').text()).toBe('No pudimos conectar con WebPay. Intenta de nuevo en unos minutos.')
    expect(submit).not.toHaveBeenCalled()
  })

  it('"Pagar con Mercado Pago" crea el pago y lleva al checkout (spec 4C-1)', async () => {
    vi.mocked(plansApi.mine).mockResolvedValue(subscription(FREE, null))
    vi.mocked(paymentsApi.startMercadoPago).mockResolvedValue({ url: 'https://mp.example/checkout?pref=1' })
    const { wrapper } = await mountWith(PlanCheckout)
    await wrapper.get('input[value="6"]').setValue(true)
    const mercadoPago = wrapper.findAll('button').find((button) => button.text() === 'Pagar con Mercado Pago')
    await mercadoPago?.trigger('click')
    await flushPromises()
    expect(paymentsApi.startMercadoPago).toHaveBeenCalledWith(6)
    expect(paymentsApi.startWebpay).not.toHaveBeenCalled()
    expect(goToCheckout).toHaveBeenCalledWith('https://mp.example/checkout?pref=1')
    expect(mercadoPago?.attributes('aria-busy')).toBe('true')
    // Mientras se va a Mercado Pago, WebPay no se puede iniciar.
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
  })

  it('si Mercado Pago no responde, su propio mensaje y se puede reintentar', async () => {
    vi.mocked(plansApi.mine).mockResolvedValue(subscription(FREE, null))
    vi.mocked(paymentsApi.startMercadoPago).mockRejectedValue(await problem(502, 'x'))
    const { wrapper } = await mountWith(PlanCheckout)
    const mercadoPago = () => wrapper.findAll('button').find((button) => button.text() === 'Pagar con Mercado Pago')
    await mercadoPago()?.trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-checkout-error]').text()).toBe('No pudimos conectar con Mercado Pago. Intenta de nuevo en unos minutos.')
    expect(goToCheckout).not.toHaveBeenCalled()
    expect(mercadoPago()?.attributes('disabled')).toBeUndefined()
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined()
  })

  it('Emprendedor con término: renovar; sin término (la demo): no aparece', async () => {
    vi.mocked(plansApi.mine).mockResolvedValue(subscription(ADVANCED, '2027-01-21'))
    const renew = await mountWith(PlanCheckout)
    expect(renew.wrapper.get('h3').text()).toBe('Renovar tu Plan Emprendedor')
    expect(renew.wrapper.text()).toContain('se suman desde el término de tu plan actual')
    renew.wrapper.unmount()

    vi.mocked(plansApi.mine).mockResolvedValue(subscription(ADVANCED, null))
    const demo = await mountWith(PlanCheckout)
    expect(demo.wrapper.find('[data-plan-checkout]').exists()).toBe(false)
  })
})

describe('PaymentResult (criterio 5)', () => {
  it('aprobado: el mensaje con el último día, limpia la URL y vuelve a pedir el plan', async () => {
    vi.mocked(plansApi.mine).mockResolvedValue(subscription(ADVANCED, '2027-03-21'))
    const { wrapper, router } = await mountWith(PaymentResult, '/cuenta?pago=aprobado#mi-plan')
    await flushPromises()
    expect(wrapper.get('[data-payment-result]').attributes('role')).toBe('status')
    expect(wrapper.text()).toContain('¡Listo! Tu Plan Emprendedor quedó activo hasta el 21 de marzo de 2027.')
    expect(router.currentRoute.value.query).toEqual({})
    expect(router.currentRoute.value.hash).toBe('#mi-plan')
    expect(plansApi.mine).toHaveBeenCalled()

    await wrapper.get('button[aria-label="Cerrar el aviso del pago"]').trigger('click')
    expect(wrapper.find('[data-payment-result]').exists()).toBe(false)
  })

  it('anulado como alerta; un valor desconocido es error; sin `pago`, nada', async () => {
    vi.mocked(plansApi.mine).mockResolvedValue(subscription(FREE, null))
    const aborted = await mountWith(PaymentResult, '/cuenta?pago=anulado')
    expect(aborted.wrapper.get('[data-payment-result]').attributes('role')).toBe('alert')
    expect(aborted.wrapper.text()).toContain('Anulaste el pago. No se hizo ningún cobro.')
    aborted.wrapper.unmount()

    const unknown = await mountWith(PaymentResult, '/cuenta?pago=pagado')
    expect(unknown.wrapper.text()).toContain('No pudimos confirmar tu pago.')
    unknown.wrapper.unmount()

    const none = await mountWith(PaymentResult, '/cuenta')
    expect(none.wrapper.find('[data-payment-result]').exists()).toBe(false)
  })
})

describe('PaymentHistory', () => {
  const payment = (overrides: Partial<Payment>): Payment => ({
    id: crypto.randomUUID(),
    gateway: 'webpay',
    createdAt: '2026-12-21T15:30:00.000Z',
    months: 3,
    amountClp: 29970,
    status: 'aprobado',
    cardLast4: '6623',
    paidAt: '2026-12-21T15:31:00.000Z',
    ...overrides,
  })

  it('cada pago con fecha, medio, meses, monto, estado y tarjeta', async () => {
    vi.mocked(paymentsApi.list).mockResolvedValue([
      payment({}),
      payment({ gateway: 'mercadopago', status: 'anulado', cardLast4: null, months: 1, amountClp: 9990 }),
    ])
    const { wrapper } = await mountWith(PaymentHistory)
    const items = wrapper.findAll('li')
    expect(items).toHaveLength(2)
    expect(items[0]?.text()).toContain('Plan Emprendedor · 3 meses · $29.970')
    expect(items[0]?.text()).toContain('21 dic 2026, 12:30 · WebPay · Tarjeta terminada en 6623')
    expect(items[0]?.text()).toContain('Aprobado')
    expect(items[1]?.text()).toContain('21 dic 2026, 12:30 · Mercado Pago')
    expect(items[1]?.text()).toContain('Anulado')
    expect(items[1]?.text()).not.toContain('Tarjeta')
    expect(items[1]?.attributes('data-gateway')).toBe('mercadopago')
  })

  it('sin pagos no aparece', async () => {
    vi.mocked(paymentsApi.list).mockResolvedValue([])
    const { wrapper } = await mountWith(PaymentHistory)
    expect(wrapper.find('[data-payment-history]').exists()).toBe(false)
  })
})
