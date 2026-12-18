import { VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { track } from '@/app/analytics'
import { ApiError } from '@/app/http/api-error'
import { createQueryClient } from '@/app/query'
import { storeApi, type Store } from '@/features/store'
import { PALETTES } from '../data/palettes'
import OnboardingPage from './OnboardingPage.vue'

vi.mock('@/app/analytics', () => ({ track: vi.fn() }))

const Empty = { render: () => null }
const palette = (id: string) => {
  const found = PALETTES.find((candidate) => candidate.id === id)
  if (!found) throw new Error(`No existe la paleta ${id}`)
  return found
}

const baseStore: Store = {
  id: 's-1',
  name: 'Panadería Doña Rosa',
  slug: 'panaderia-dona-rosa',
  category: { code: 'panaderia', label: 'Panadería y pastelería' },
  whatsapp: '+56912345678',
  primaryColor: null,
  secondaryColor: null,
  paymentMethods: [],
  plan: { code: 'gratuito', name: 'Plan Gratuito', productLimit: 100 },
  products: { total: 0, published: 0 },
  onboardingStatus: 'paso_2',
  onboardingStep: 2,
  activated: false,
}

const storeAt = (step: 1 | 2 | 3 | 4 | null, overrides: Partial<Store> = {}): Store => ({
  ...baseStore,
  onboardingStatus: step === null ? 'completo' : (`paso_${step}` as Store['onboardingStatus']),
  onboardingStep: step,
  ...overrides,
})

const problem = (status: number, body: Record<string, unknown>) =>
  ApiError.fromResponse(
    new Response(JSON.stringify({ status, ...body }), { status, headers: { 'content-type': 'application/problem+json' } }),
  )

async function setup(initial: Store | null | Error) {
  if (initial instanceof Error) vi.spyOn(storeApi, 'mine').mockRejectedValue(initial)
  else vi.spyOn(storeApi, 'mine').mockResolvedValue(initial)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/onboarding', name: 'onboarding', component: OnboardingPage },
      { path: '/dashboard', name: 'dashboard', component: Empty },
      { path: '/login', name: 'login', component: Empty },
    ],
  })
  await router.push('/onboarding')
  await router.isReady()
  const queryClient = createQueryClient()
  queryClient.setDefaultOptions({ queries: { retry: false } })
  const wrapper = mount(OnboardingPage, {
    global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router }
}

type Wrapper = Awaited<ReturnType<typeof setup>>['wrapper']

const heading = (wrapper: Wrapper) => wrapper.get('h1').text()
const progress = (wrapper: Wrapper) => wrapper.get('[role="progressbar"]').attributes('aria-valuenow')
const buttonByText = (wrapper: Wrapper, text: string) => {
  const button = wrapper.findAll('button').find((candidate) => candidate.text().includes(text))
  if (!button) throw new Error(`No hay un botón "${text}"`)
  return button
}

async function submit(wrapper: Wrapper) {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

describe('OnboardingPage (spec 1B-2)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.innerHTML = ''
    vi.mocked(track).mockClear()
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('sin tienda empieza en el paso 1 y valida en el cliente con foco al primer error (criterios 1 y 3)', async () => {
    const create = vi.spyOn(storeApi, 'create')
    const { wrapper } = await setup(null)
    expect(heading(wrapper)).toBe('¡Bienvenido/a a DigitalizaTuPyme!')
    expect(wrapper.text()).toContain('Paso 1 de 4')
    expect(progress(wrapper)).toBe('1')
    expect(wrapper.find('[aria-label="Volver al paso anterior"]').exists()).toBe(false)

    await submit(wrapper)
    expect(create).not.toHaveBeenCalled()
    const name = wrapper.get('input[name="storeName"]')
    expect(document.activeElement).toBe(name.element)
    expect(name.attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('select[name="category"]').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('input[name="whatsapp"]').attributes('aria-invalid')).toBe('true')
    wrapper.unmount()
  })

  it('el paso 1 crea la tienda y avanza al paso 2 con foco en su título (criterio 1)', async () => {
    const create = vi.spyOn(storeApi, 'create').mockResolvedValue(storeAt(2))
    const { wrapper } = await setup(null)
    await wrapper.get('input[name="storeName"]').setValue('Panadería Doña Rosa')
    await wrapper.get('select[name="category"]').setValue('panaderia')
    await wrapper.get('input[name="whatsapp"]').setValue('9 1234 5678')
    await submit(wrapper)

    expect(create).toHaveBeenCalledWith({ name: 'Panadería Doña Rosa', category: 'panaderia', whatsapp: '9 1234 5678', complete: true })
    expect(heading(wrapper)).toBe('Elige los colores de tu tienda')
    expect(progress(wrapper)).toBe('2')
    expect(document.activeElement).toBe(wrapper.get('h1').element)
    expect(track).toHaveBeenCalledWith('onboarding_step', { step: 1 })
    wrapper.unmount()
  })

  it('un 422 de la API queda en su campo y un 409 en el aviso general (criterio 3)', async () => {
    const create = vi
      .spyOn(storeApi, 'create')
      .mockRejectedValueOnce(
        await problem(422, { detail: 'Revisa los campos marcados.', errors: [{ path: 'whatsapp', message: 'Número no válido.', code: 'custom' }] }),
      )
      .mockRejectedValueOnce(await problem(409, { detail: 'Ya tienes una tienda. Continúa con su configuración.' }))
    const { wrapper } = await setup(null)
    await wrapper.get('input[name="storeName"]').setValue('Panadería')
    await wrapper.get('select[name="category"]').setValue('otro')
    await wrapper.get('input[name="whatsapp"]').setValue('912345678')
    await submit(wrapper)
    const whatsapp = wrapper.get('input[name="whatsapp"]')
    expect(whatsapp.attributes('aria-invalid')).toBe('true')
    expect(wrapper.text()).toContain('Número no válido.')
    expect(document.activeElement).toBe(whatsapp.element)

    await submit(wrapper)
    expect(create).toHaveBeenCalledTimes(2)
    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toContain('Ya tienes una tienda.')
    expect(document.activeElement).toBe(alert.element)
    wrapper.unmount()
  })

  it('retoma el paso pendiente y "Atrás" muestra lo guardado; continuar no salta el pendiente (criterio 2)', async () => {
    const saveIdentity = vi.spyOn(storeApi, 'saveIdentity').mockResolvedValue(storeAt(3))
    const { wrapper } = await setup(storeAt(3))
    expect(heading(wrapper)).toBe('Agrega tu primer producto')

    await wrapper.get('[aria-label="Volver al paso anterior"]').trigger('click')
    await wrapper.get('[aria-label="Volver al paso anterior"]').trigger('click')
    await flushPromises()
    expect(heading(wrapper)).toBe('¡Bienvenido/a a DigitalizaTuPyme!')
    expect((wrapper.get('input[name="storeName"]').element as HTMLInputElement).value).toBe('Panadería Doña Rosa')
    expect((wrapper.get('select[name="category"]').element as HTMLSelectElement).value).toBe('panaderia')
    expect((wrapper.get('input[name="whatsapp"]').element as HTMLInputElement).value).toBe('9 1234 5678')

    await submit(wrapper)
    expect(saveIdentity).toHaveBeenCalledWith(expect.objectContaining({ complete: true }))
    expect(heading(wrapper)).toBe('Elige los colores de tu tienda')
    wrapper.unmount()
  })

  it('"Guardar y continuar después" guarda sin avanzar y va al dashboard (criterio 2)', async () => {
    const saveColors = vi.spyOn(storeApi, 'saveColors').mockResolvedValue(storeAt(2))
    const { wrapper, router } = await setup(storeAt(2))
    await wrapper.get('input[value="terracota"]').setValue(true)
    await buttonByText(wrapper, 'Guardar y continuar después').trigger('click')
    await flushPromises()
    const terracota = palette('terracota')
    expect(saveColors).toHaveBeenCalledWith({ primaryColor: terracota.primary, secondaryColor: terracota.secondary, complete: false })
    expect(router.currentRoute.value.name).toBe('dashboard')
    expect(track).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('el paso 2 se puede omitir sin enviar colores (criterio 4)', async () => {
    const saveColors = vi.spyOn(storeApi, 'saveColors').mockResolvedValue(storeAt(3))
    const { wrapper } = await setup(storeAt(2, { primaryColor: palette('bosque').primary, secondaryColor: palette('bosque').secondary }))
    expect((wrapper.get('input[value="bosque"]').element as HTMLInputElement).checked).toBe(true)
    await buttonByText(wrapper, 'Omitir por ahora').trigger('click')
    await flushPromises()
    expect(saveColors).toHaveBeenCalledWith({ complete: true })
    expect(heading(wrapper)).toBe('Agrega tu primer producto')
    wrapper.unmount()
  })

  it('el paso 3 crea el producto publicado por defecto (criterio 5)', async () => {
    const createProduct = vi.spyOn(storeApi, 'createProduct').mockResolvedValue({
      id: 'p-1',
      name: 'Marraqueta',
      priceClp: 2500,
      published: true,
      stock: { current: 10, minimum: 0 },
    })
    const saveStep = vi.spyOn(storeApi, 'saveProductsStep').mockResolvedValue(storeAt(4, { products: { total: 1, published: 1 } }))
    const { wrapper } = await setup(storeAt(3))
    expect((wrapper.get('input[name="published"]').element as HTMLInputElement).checked).toBe(true)

    await submit(wrapper)
    expect(createProduct).not.toHaveBeenCalled()
    expect(wrapper.get('input[name="price"]').attributes('aria-invalid')).toBe('true')

    await wrapper.get('input[name="productName"]').setValue('Marraqueta')
    await wrapper.get('input[name="price"]').setValue('2.500')
    await wrapper.get('input[name="stock"]').setValue('10')
    await submit(wrapper)
    expect(createProduct).toHaveBeenCalledWith({ name: 'Marraqueta', priceClp: 2500, stock: 10, published: true })
    expect(saveStep).toHaveBeenCalledWith(true)
    expect(heading(wrapper)).toBe('¿Cómo te pagan tus clientes?')
    wrapper.unmount()
  })

  it('si el paso 3 falla después de crear el producto, reintentar no lo duplica (criterio 5)', async () => {
    const createProduct = vi.spyOn(storeApi, 'createProduct').mockResolvedValue({
      id: 'p-1',
      name: 'Pan',
      priceClp: 100,
      published: true,
      stock: { current: 1, minimum: 0 },
    })
    const saveStep = vi
      .spyOn(storeApi, 'saveProductsStep')
      .mockRejectedValueOnce(ApiError.network())
      .mockResolvedValueOnce(storeAt(4, { products: { total: 1, published: 1 } }))
    const { wrapper } = await setup(storeAt(3))
    await wrapper.get('input[name="productName"]').setValue('Pan')
    await wrapper.get('input[name="price"]').setValue('100')
    await wrapper.get('input[name="stock"]').setValue('1')
    await submit(wrapper)
    expect(wrapper.get('[role="alert"]').text()).toContain('No pudimos conectar con el servidor')
    await submit(wrapper)
    expect(createProduct).toHaveBeenCalledTimes(1)
    expect(saveStep).toHaveBeenCalledTimes(2)
    expect(heading(wrapper)).toBe('¿Cómo te pagan tus clientes?')
    wrapper.unmount()
  })

  it('con productos ya cargados, el paso 3 permite continuar sin crear otro (criterio 5)', async () => {
    const createProduct = vi.spyOn(storeApi, 'createProduct')
    vi.spyOn(storeApi, 'saveProductsStep').mockResolvedValue(storeAt(4, { products: { total: 2, published: 1 } }))
    const { wrapper } = await setup(storeAt(3, { products: { total: 2, published: 1 } }))
    expect(wrapper.text()).toContain('Ya agregaste 2 productos.')
    await submit(wrapper)
    expect(createProduct).not.toHaveBeenCalled()
    expect(heading(wrapper)).toBe('¿Cómo te pagan tus clientes?')
    wrapper.unmount()
  })

  it('el paso 4 exige una forma de pago y al terminar va al dashboard (criterios 6 y 8)', async () => {
    const savePayments = vi
      .spyOn(storeApi, 'savePayments')
      .mockResolvedValue(storeAt(null, { paymentMethods: ['efectivo', 'transferencia'], activated: true }))
    const { wrapper, router } = await setup(storeAt(4, { products: { total: 1, published: 1 } }))
    await submit(wrapper)
    expect(savePayments).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Elige al menos una forma de recibir pagos.')
    const efectivo = wrapper.get('input[value="efectivo"]')
    expect(document.activeElement).toBe(efectivo.element)

    await efectivo.setValue(true)
    await wrapper.get('input[value="transferencia"]').setValue(true)
    await submit(wrapper)
    expect(savePayments).toHaveBeenCalledWith({ paymentMethods: ['efectivo', 'transferencia'], complete: true })
    expect(track).toHaveBeenCalledWith('onboarding_step', { step: 4 })
    expect(track).toHaveBeenCalledWith('onboarding_complete', {})
    expect(router.currentRoute.value.name).toBe('dashboard')
    wrapper.unmount()
  })

  it('con el onboarding completo lleva al dashboard', async () => {
    const { router, wrapper } = await setup(storeAt(null))
    expect(router.currentRoute.value.name).toBe('dashboard')
    wrapper.unmount()
  })

  it('si no carga la tienda muestra el error con "Reintentar" (4 estados)', async () => {
    const { wrapper } = await setup(ApiError.network())
    expect(wrapper.text()).toContain('No pudimos cargar tu tienda')
    vi.mocked(storeApi.mine).mockResolvedValue(storeAt(2))
    await buttonByText(wrapper, 'Reintentar').trigger('click')
    await flushPromises()
    expect(heading(wrapper)).toBe('Elige los colores de tu tienda')
    wrapper.unmount()
  })
})
