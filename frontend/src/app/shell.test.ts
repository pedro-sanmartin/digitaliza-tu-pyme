import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView, type RouteMeta } from 'vue-router'
import { DESKTOP_FOOTER_NAV, DESKTOP_NAV, MOBILE_NAV, STORE_BRAND_PLACEHOLDER, STORE_HOME } from './navigation'
import { HeaderActions, PublicLayout, StoreLayout } from '@/shared/layouts'

/** Shell de tienda con la navegación real de la app (spec 0D-1, criterios 1–4). */

const Page = defineComponent({ render: () => h('p', 'contenido') })
const WithActions = defineComponent({ render: () => h(HeaderActions, () => h('button', { type: 'button' }, 'Buscar')) })

const store = (title: string, extra: RouteMeta = {}): RouteMeta => ({ layout: 'store', title, ...extra })

async function mountShell(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/dashboard', name: 'dashboard', component: Page, meta: store('Inicio', { home: true }) },
      { path: '/productos', name: 'productos', component: WithActions, meta: store('Mis productos') },
      { path: '/inventario', name: 'inventario', component: Page, meta: store('Inventario') },
      { path: '/pedidos', name: 'pedidos', component: Page, meta: store('Pedidos') },
      { path: '/reportes', name: 'reportes', component: Page, meta: store('Reportes') },
      { path: '/cuenta', name: 'cuenta', component: Page, meta: store('Mi cuenta') },
    ],
  })
  await router.push(path)
  await router.isReady()
  const Shell = defineComponent({
    render: () =>
      h(
        StoreLayout,
        {
          mobileNav: MOBILE_NAV,
          desktopNav: DESKTOP_NAV,
          desktopFooterNav: DESKTOP_FOOTER_NAV,
          brandName: STORE_BRAND_PLACEHOLDER,
          homeTo: STORE_HOME,
        },
        () => h(RouterView),
      ),
  })
  const wrapper = mount(Shell, { global: { plugins: [router] }, attachTo: document.body })
  await new Promise((resolve) => setTimeout(resolve))
  return { wrapper, router }
}

const currentLabels = (wrapper: Awaited<ReturnType<typeof mountShell>>['wrapper'], nav: 'mobile' | 'desktop') =>
  wrapper
    .findAll(nav === 'mobile' ? '.fixed nav a[aria-current="page"]' : 'aside nav a[aria-current="page"]')
    .map((link) => link.text())

describe('StoreLayout con la navegación de la app', () => {
  it('barra inferior con los 4 ítems del mockup y barra lateral con todas las secciones (decisiones 1.a y 2.a)', async () => {
    const { wrapper } = await mountShell('/pedidos')
    expect(wrapper.findAll('.fixed nav a').map((link) => link.text())).toEqual(['Inicio', 'Productos', 'Pedidos', 'Mi cuenta'])
    expect(wrapper.findAll('aside nav a').map((link) => link.text())).toEqual([
      'Inicio',
      'Productos',
      'Inventario',
      'Pedidos',
      'Reportes',
      'Mi cuenta',
    ])
    expect(currentLabels(wrapper, 'mobile')).toEqual(['Pedidos'])
    expect(currentLabels(wrapper, 'desktop')).toEqual(['Pedidos'])
    wrapper.unmount()
  })

  it.each([
    ['/inventario', 'Productos', 'Inventario'],
    ['/reportes', 'Inicio', 'Reportes'],
    ['/cuenta', 'Mi cuenta', 'Mi cuenta'],
  ])('%s marca %s en móvil y %s en escritorio', async (path, mobile, desktop) => {
    const { wrapper } = await mountShell(path)
    expect(currentLabels(wrapper, 'mobile')).toEqual([mobile])
    expect(currentLabels(wrapper, 'desktop')).toEqual([desktop])
    wrapper.unmount()
  })

  it('en Inicio el header muestra la marca y no un h1 (decisión 4.a, sin notificaciones)', async () => {
    const { wrapper } = await mountShell('/dashboard')
    const header = wrapper.get('header')
    expect(header.text()).toContain('Mi tienda')
    expect(header.find('h1').exists()).toBe(false)
    expect(header.find('[aria-label="Volver al inicio"]').exists()).toBe(false)
    expect(header.find('button').exists()).toBe(false)
    wrapper.unmount()
  })

  it('en las demás pantallas el título es el h1 del header, con "Volver al inicio" solo en móvil', async () => {
    const { wrapper } = await mountShell('/inventario')
    expect(wrapper.get('header h1').text()).toBe('Inventario')
    const back = wrapper.get('header a[aria-label="Volver al inicio"]')
    expect(back.attributes('href')).toBe('/dashboard')
    expect(back.classes()).toContain('md:hidden')
    wrapper.unmount()
  })

  it('las acciones de la pantalla aparecen en el header (HeaderActions)', async () => {
    const { wrapper } = await mountShell('/productos')
    expect(document.querySelector('#header-actions button')?.textContent).toBe('Buscar')
    wrapper.unmount()
  })

  it('"Saltar al contenido" es el primer enlace y enfoca main', async () => {
    const { wrapper } = await mountShell('/pedidos')
    const skip = wrapper.findAll('a')[0]
    expect(skip?.text()).toBe('Saltar al contenido')
    await skip?.trigger('click')
    expect(document.activeElement?.id).toBe('contenido')
    expect(wrapper.get('main').attributes('tabindex')).toBe('-1')
    wrapper.unmount()
  })
})

describe('PublicLayout (alcance 5)', () => {
  async function mountPublic(authenticated: boolean) {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: Page }] })
    await router.push('/')
    await router.isReady()
    return mount(PublicLayout, {
      props: { authenticated, appTo: '/' },
      slots: { default: () => h(Page) },
      global: { plugins: [router] },
    })
  }

  it('sin sesión ofrece iniciar sesión', async () => {
    const wrapper = await mountPublic(false)
    expect(wrapper.get('header').text()).toContain('Iniciar sesión')
    expect(wrapper.get('header').text()).not.toContain('Ir a mi tienda')
  })

  it('con sesión ofrece volver a la tienda', async () => {
    const wrapper = await mountPublic(true)
    expect(wrapper.get('header').text()).toContain('Ir a mi tienda')
    expect(wrapper.get('header').text()).not.toContain('Iniciar sesión')
  })
})
