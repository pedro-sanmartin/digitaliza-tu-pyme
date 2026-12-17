import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import NotFoundView from './NotFoundView.vue'
import { useSessionStore } from '@/stores/session'

const Empty = { render: () => null }

async function mountNotFound() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: Empty },
      { path: '/dashboard', name: 'dashboard', component: Empty },
      { path: '/:pathMatch(.*)*', component: NotFoundView },
    ],
  })
  await router.push('/no-existe')
  await router.isReady()
  return mount(NotFoundView, { global: { plugins: [router] } })
}

describe('NotFoundView (criterio 7)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('título h1 y "Volver al inicio" a la landing sin sesión', async () => {
    const wrapper = await mountNotFound()
    expect(wrapper.get('h1').text()).toBe('No encontramos esta página')
    const back = wrapper.get('a')
    expect(back.text()).toBe('Volver al inicio')
    expect(back.attributes('href')).toBe('/')
  })

  it('con sesión, "Volver al inicio" lleva al dashboard', async () => {
    useSessionStore().$patch({
      accessToken: 't',
      status: 'authenticated',
      user: { id: '1', name: 'Rosa', email: 'rosa@pyme.cl', role: 'admin_tienda' },
    })
    const wrapper = await mountNotFound()
    expect(wrapper.get('a').attributes('href')).toBe('/dashboard')
  })
})
