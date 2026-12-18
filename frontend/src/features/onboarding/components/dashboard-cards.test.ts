import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createTestRouter } from '@/shared/testing/router'
import SetupProgressCard from './SetupProgressCard.vue'

async function routerPlugin() {
  const router = await createTestRouter()
  router.addRoute({ path: '/onboarding', name: 'onboarding', component: { render: () => null } })
  return { plugins: [router] }
}

const mountProgress = async (step: 1 | 2 | 3 | 4) => mount(SetupProgressCard, { props: { step }, global: await routerPlugin() })

describe('SetupProgressCard (criterio 7)', () => {
  it('muestra el paso pendiente y lleva al onboarding', async () => {
    const wrapper = await mountProgress(3)
    expect(wrapper.get('h2').text()).toBe('Termina de configurar tu tienda (paso 3 de 4)')
    const link = wrapper.get('a')
    expect(link.text()).toContain('Continuar configuración')
    expect(link.attributes('href')).toBe('/onboarding')
  })
})
