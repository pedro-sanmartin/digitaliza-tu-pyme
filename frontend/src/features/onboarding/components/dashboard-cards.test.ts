import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Store } from '@/features/store'
import { createTestRouter } from '@/shared/testing/router'
import SetupProgressCard from './SetupProgressCard.vue'
import StoreReadyCard from './StoreReadyCard.vue'

const store: Store = {
  id: 's-1',
  name: 'Panadería Doña Rosa',
  slug: 'panaderia-dona-rosa',
  category: { code: 'panaderia', label: 'Panadería y pastelería' },
  whatsapp: '+56912345678',
  primaryColor: null,
  secondaryColor: null,
  paymentMethods: ['efectivo'],
  plan: { code: 'gratuito', name: 'Plan Gratuito', productLimit: 100 },
  products: { total: 1, published: 1 },
  onboardingStatus: 'completo',
  onboardingStep: null,
  activated: true,
}

async function routerPlugin() {
  const router = await createTestRouter()
  router.addRoute({ path: '/onboarding', name: 'onboarding', component: { render: () => null } })
  return { plugins: [router] }
}

const mountProgress = async (step: 1 | 2 | 3 | 4) => mount(SetupProgressCard, { props: { step }, global: await routerPlugin() })
const mountReady = async (value: Store) => mount(StoreReadyCard, { props: { store: value }, global: await routerPlugin() })

describe('SetupProgressCard (criterio 7)', () => {
  it('muestra el paso pendiente y lleva al onboarding', async () => {
    const wrapper = await mountProgress(3)
    expect(wrapper.get('h2').text()).toBe('Termina de configurar tu tienda (paso 3 de 4)')
    const link = wrapper.get('a')
    expect(link.text()).toContain('Continuar configuración')
    expect(link.attributes('href')).toBe('/onboarding')
  })
})

describe('StoreReadyCard (criterio 6)', () => {
  const clipboard = (writeText: (value: string) => Promise<void>) =>
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('muestra el enlace /t/:slug y comparte por WhatsApp en otra pestaña', async () => {
    const wrapper = await mountReady(store)
    expect(wrapper.get('h2').text()).toBe('¡Tu tienda está lista!')
    const url = `${window.location.origin}/t/panaderia-dona-rosa`
    expect((wrapper.get('#store-link').element as HTMLInputElement).value).toBe(url)

    const share = wrapper.findAll('a').find((link) => link.text().includes('Compartir por WhatsApp'))
    expect(share?.attributes('href')).toBe(`https://wa.me/?text=${encodeURIComponent(`¡Visita mi tienda Panadería Doña Rosa! ${url}`)}`)
    expect(share?.attributes('target')).toBe('_blank')
    expect(share?.attributes('rel')).toBe('noopener noreferrer')
    expect(share?.text()).toContain('(se abre en otra pestaña)')
    expect(wrapper.text()).not.toContain('Ver mi vitrina')
  })

  it('copia el enlace y lo anuncia; si el portapapeles falla, pide copiarlo a mano', async () => {
    const writeText = vi.fn<(value: string) => Promise<void>>().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denegado'))
    clipboard(writeText)
    const wrapper = await mountReady(store)
    const copy = wrapper.findAll('button').find((button) => button.text().includes('Copiar enlace'))
    const live = wrapper.get('[aria-live="polite"]')

    await copy?.trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/t/panaderia-dona-rosa`)
    expect(live.text()).toBe('Enlace copiado.')

    await copy?.trigger('click')
    await flushPromises()
    expect(live.text()).toBe('No pudimos copiarlo. Copia el enlace manualmente.')
  })

  it('sin productos publicados avisa que falta publicar (D-22)', async () => {
    const wrapper = await mountReady({ ...store, activated: false, products: { total: 1, published: 0 } })
    expect(wrapper.text()).toContain('Publica al menos un producto para que tus clientes lo vean.')
  })
})
