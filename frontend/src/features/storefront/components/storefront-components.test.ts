import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/app/http'
import { DEFAULT_PALETTE } from '@/features/onboarding/data/palettes'
import { storefrontApi, type PublicStore, type StorefrontProduct } from '../api/storefront.api'
import CheckoutDialog from './CheckoutDialog.vue'
import StorefrontHeader from './StorefrontHeader.vue'
import StorefrontProductCard from './StorefrontProductCard.vue'
import StorefrontShareCard from './StorefrontShareCard.vue'

/** Componentes de la spec 3B-2. Los códigos de prueba no usan "#" (check-tokens). */

// Colores de las paletas del onboarding (datos de tienda): el primario de la marca es oscuro y su secundario, claro.
const DARK = DEFAULT_PALETTE.primary
const LIGHT = DEFAULT_PALETTE.secondary

vi.mock('../api/storefront.api', async (original) => ({
  ...(await original<typeof import('../api/storefront.api')>()),
  storefrontApi: { get: vi.fn(), order: vi.fn() },
}))

const product = (overrides: Partial<StorefrontProduct> = {}): StorefrontProduct => ({
  id: 'p-hallulla',
  name: 'Hallulla',
  description: 'Hallulla tradicional de horno.',
  priceClp: 1200,
  imageUrl: null,
  categoryId: 1,
  available: true,
  ...overrides,
})

const store = (overrides: Partial<PublicStore> = {}): PublicStore => ({
  name: 'Panadería Doña Rosa',
  slug: 'panaderia-dona-rosa',
  category: { code: 'panaderia', label: 'Panadería y pastelería' },
  description: 'Pan del día.',
  logoUrl: null,
  primaryColor: null,
  secondaryColor: null,
  whatsapp: '+56900000000',
  paymentMethods: ['efectivo', 'transferencia'],
  ...overrides,
})

afterEach(() => {
  document.body.innerHTML = ''
})

describe('StorefrontProductCard', () => {
  it('"Agregar" con el nombre del producto; ya agregado, el contador', async () => {
    const wrapper = mount(StorefrontProductCard, { props: { product: product(), quantity: 0 } })
    expect(wrapper.text()).toContain('$1.200')
    await wrapper.get('[aria-label="Agregar Hallulla"]').trigger('click')
    expect(wrapper.emitted('increment')).toHaveLength(1)

    await wrapper.setProps({ quantity: 2 })
    expect(wrapper.find('[aria-label="Agregar Hallulla"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('2 de Hallulla en tu pedido')
    await wrapper.get('[aria-label="Quitar una unidad de Hallulla"]').trigger('click')
    expect(wrapper.emitted('decrement')).toHaveLength(1)
  })

  it('un agotado se ve pero no se puede agregar', () => {
    const wrapper = mount(StorefrontProductCard, { props: { product: product({ available: false }), quantity: 0 } })
    expect(wrapper.text()).toContain('Agotado')
    expect(wrapper.get('[aria-label="Agotado: Hallulla"]').attributes('disabled')).toBeDefined()
  })
})

describe('StorefrontHeader', () => {
  it('usa el color de la tienda como dato y elige el texto con contraste', () => {
    const dark = mount(StorefrontHeader, { props: { store: store({ primaryColor: DARK }) } })
    const header = dark.get('[data-storefront-header]')
    expect(header.attributes('style')).toContain(`--store-color: ${DARK}`)
    expect(header.classes()).toContain('text-on-primary')
    expect(dark.get('h1').text()).toBe('Panadería Doña Rosa')

    const light = mount(StorefrontHeader, { props: { store: store({ primaryColor: LIGHT }) } })
    expect(light.get('[data-storefront-header]').classes()).toContain('text-on-surface')

    const none = mount(StorefrontHeader, { props: { store: store() } })
    expect(none.get('[data-storefront-header]').classes()).toContain('bg-primary')
    expect(none.text()).toContain('P')
  })
})

describe('StorefrontShareCard (decisión 4)', () => {
  it('enlace, ver, copiar y compartir; sin productos publicados lo avisa', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    const wrapper = mount(StorefrontShareCard, {
      props: { name: 'Panadería Doña Rosa', slug: 'panaderia-dona-rosa', activated: false },
      attachTo: document.body,
    })
    const url = `${window.location.origin}/t/panaderia-dona-rosa`
    expect((wrapper.get('input').element as HTMLInputElement).value).toBe(url)
    const href = (text: string) => wrapper.findAll('a').find((link) => link.text().includes(text))?.attributes('href')
    expect(href('Ver mi vitrina')).toBe(url)
    expect(href('Compartir por WhatsApp')).toBe(
      `https://wa.me/?text=${encodeURIComponent(`¡Visita mi tienda Panadería Doña Rosa! ${url}`)}`,
    )
    expect(wrapper.text()).toContain('Publica al menos un producto')

    await wrapper.findAll('button').find((button) => button.text().includes('Copiar enlace'))?.trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith(url)
    expect(wrapper.get('[role="status"]').text()).toBe('Enlace copiado')
    vi.unstubAllGlobals()
    wrapper.unmount()
  })
})

describe('CheckoutDialog', () => {
  const lines = [{ product: product(), quantity: 2, subtotalClp: 2400 }]

  async function mountDialog() {
    const wrapper = mount(CheckoutDialog, {
      props: { open: true, slug: 'panaderia-dona-rosa', store: store(), lines },
      attachTo: document.body,
    })
    await flushPromises()
    return wrapper
  }

  const submit = (wrapper: Awaited<ReturnType<typeof mountDialog>>) => wrapper.get('form').trigger('submit')

  it('no envía sin nombre ni celular y muestra el error en cada campo', async () => {
    const wrapper = await mountDialog()
    expect(wrapper.text()).toContain('$2.400')
    expect(wrapper.text()).toContain('Pagas directamente a la tienda: Efectivo o Transferencia.')
    await submit(wrapper)
    await flushPromises()
    expect(storefrontApi.order).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Ingresa tu nombre.')
    expect(wrapper.text()).toContain('Ingresa tu celular.')
    wrapper.unmount()
  })

  it('envía el pedido con el campo trampa vacío y muestra la confirmación con el aviso por WhatsApp', async () => {
    vi.mocked(storefrontApi.order).mockResolvedValue({
      order: {
        orderCode: 'PED-294',
        createdAt: '2026-12-20T15:00:00.000Z',
        customerName: 'Camila Rojas',
        lines: [{ name: 'Hallulla', quantity: 2, unitPriceClp: 1200, subtotalClp: 2400 }],
        totalClp: 2400,
      },
      store: { name: 'Panadería Doña Rosa', slug: 'panaderia-dona-rosa', whatsapp: '+56900000000', paymentMethods: ['efectivo'] },
    })
    const wrapper = await mountDialog()
    const inputs = wrapper.findAll('input')
    await inputs[0]?.setValue('Camila Rojas')
    await inputs[1]?.setValue('9 5555 1234')
    await submit(wrapper)
    await flushPromises()

    expect(storefrontApi.order).toHaveBeenCalledWith('panaderia-dona-rosa', {
      customerName: 'Camila Rojas',
      customerPhone: '9 5555 1234',
      customerEmail: '',
      items: [{ productId: 'p-hallulla', quantity: 2 }],
      website: '',
    })
    expect(wrapper.emitted('placed')).toHaveLength(1)
    expect(wrapper.text()).toContain('¡Pedido enviado!')
    expect(wrapper.get('[data-order-code]').text()).toBe('PED-294')
    expect(wrapper.text()).toContain('La tienda te contactará al 9 5555 1234.')
    const notice = wrapper.findAll('a').find((link) => link.text().includes('Avisar a la tienda por WhatsApp'))
    expect(notice?.attributes('href')).toMatch(/^https:\/\/wa\.me\/56900000000\?text=Hola%20Panader/)
    wrapper.unmount()
  })

  it('un 409 de stock aparece en su línea', async () => {
    vi.mocked(storefrontApi.order).mockRejectedValue(
      await ApiError.fromResponse(
        new Response(
          JSON.stringify({
            detail: 'No hay stock suficiente para este pedido.',
            errors: [{ path: 'items.0.quantity', message: 'Solo queda 1 unidad de Hallulla; el pedido lleva 2.', code: 'custom' }],
          }),
          { status: 409, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
    )
    const wrapper = await mountDialog()
    const inputs = wrapper.findAll('input')
    await inputs[0]?.setValue('Camila Rojas')
    await inputs[1]?.setValue('9 5555 1234')
    await submit(wrapper)
    await flushPromises()

    expect(wrapper.get('[data-cart-line="p-hallulla"]').text()).toContain('Solo queda 1 unidad de Hallulla; el pedido lleva 2.')
    expect(wrapper.get('[role="alert"]').text()).toBe('Revisa los productos marcados en tu pedido.')
    expect(wrapper.emitted('placed')).toBeUndefined()
    wrapper.unmount()
  })
})
