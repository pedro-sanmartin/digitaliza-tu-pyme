import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useSessionStore } from '@/stores/session'
import LandingPage from './LandingPage.vue'

const Empty = { render: () => null }

async function setup() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: LandingPage },
      { path: '/dashboard', name: 'dashboard', component: Empty },
      { path: '/:any(.*)*', component: Empty },
    ],
  })
  await router.push('/')
  await router.isReady()
  return mount(LandingPage, { global: { plugins: [router] }, attachTo: document.body })
}

describe('LandingPage (pantalla P1, criterio 1)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.innerHTML = ''
  })

  it('tiene el hero como único h1, beneficios, testimonio de ejemplo y registro', async () => {
    const wrapper = await setup()
    expect(wrapper.findAll('h1').map((heading) => heading.text())).toEqual(['Tu tienda en línea en 30 minutos'])
    expect(wrapper.findAll('h2').map((heading) => heading.text())).toEqual([
      'Pensado para tu negocio',
      'Testimonio de ejemplo',
      'Crea tu tienda gratis hoy',
    ])
    expect(wrapper.findAll('#beneficios h3').map((heading) => heading.text())).toEqual([
      'Fácil de usar',
      'Precios accesibles',
      'Soporte en español',
    ])
    // Decisión 2.a: el testimonio es ficticio y lo dice a la vista.
    expect(wrapper.get('figure').text()).toContain('Testimonio de ejemplo')
    expect(wrapper.find('#registro form').exists()).toBe(true)
    wrapper.unmount()
  })

  it('la ilustración es WebP responsiva, con tamaño reservado y prioridad alta (decisión 4.a)', async () => {
    const wrapper = await setup()
    const img = wrapper.get('img')
    expect(img.attributes('srcset')).toMatch(/hero-600.*600w, .*hero-1200.*1200w/)
    expect(img.attributes()).toMatchObject({ width: '1200', height: '896', fetchpriority: 'high' })
    expect(img.attributes('alt')).toContain('Emprendedora')
    wrapper.unmount()
  })

  it('"Crear mi tienda gratis" baja al registro y enfoca el primer campo', async () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    const wrapper = await setup()
    await wrapper.get('a[href="#registro"]').trigger('click')
    expect(scrollIntoView).toHaveBeenCalled()
    expect(document.activeElement).toBe(wrapper.get('input[name="name"]').element)

    await wrapper.get('a[href="#beneficios"]').trigger('click')
    expect(document.activeElement?.id).toBe('beneficios')
    wrapper.unmount()
  })

  it('"¿Ya tienes cuenta? Inicia sesión" lleva al login (criterio 5)', async () => {
    const wrapper = await setup()
    expect(wrapper.get('#registro a[href="/login"]').text()).toBe('¿Ya tienes cuenta? Inicia sesión')
    wrapper.unmount()
  })

  it('con sesión, el registro se reemplaza por "Ir a mi tienda" (criterio 5)', async () => {
    const session = useSessionStore()
    session.$patch({ status: 'authenticated' })
    const wrapper = await setup()
    expect(wrapper.find('#registro form').exists()).toBe(false)
    expect(wrapper.get('#registro').text()).toContain('Ya tienes tu cuenta')
    expect(wrapper.get('#registro a[href="/dashboard"]').text()).toContain('Ir a mi tienda')
    wrapper.unmount()
  })
})
