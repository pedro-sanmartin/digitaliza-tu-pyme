import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { CircleUserRound, House, Package, Warehouse } from '@lucide/vue'
import SideNav from './SideNav.vue'
import { createTestRouter } from '../testing/router'
import type { NavItem } from './types'

const items: NavItem[] = [
  { label: 'Inicio', icon: House, to: '/' },
  { label: 'Productos', icon: Package, to: '/productos' },
  { label: 'Inventario', icon: Warehouse, to: '/inventario' },
]
const footerItems: NavItem[] = [{ label: 'Mi cuenta', icon: CircleUserRound, to: '/reportes' }]

describe('SideNav (decisión 1.a de 0D-1)', () => {
  it('un nav con etiqueta, las secciones y el pie al final', async () => {
    const router = await createTestRouter('/')
    const wrapper = mount(SideNav, { props: { items, footerItems }, global: { plugins: [router] } })
    expect(wrapper.get('nav').attributes('aria-label')).toBe('Navegación principal')
    const lists = wrapper.findAll('ul')
    expect(lists).toHaveLength(2)
    expect(lists[0]?.findAll('a').map((link) => link.text())).toEqual(['Inicio', 'Productos', 'Inventario'])
    expect(lists[1]?.text()).toBe('Mi cuenta')
  })

  it('en escritorio cada sección se marca en su propia ruta (Inventario no marca Productos)', async () => {
    const router = await createTestRouter('/inventario')
    const wrapper = mount(SideNav, { props: { items, footerItems }, global: { plugins: [router] } })
    expect(wrapper.findAll('a[aria-current="page"]').map((link) => link.text())).toEqual(['Inventario'])
  })

  it('solo desde md (en móvil se usa BottomNav)', async () => {
    const router = await createTestRouter('/')
    const wrapper = mount(SideNav, { props: { items }, global: { plugins: [router] } })
    expect(wrapper.get('nav').classes()).toEqual(expect.arrayContaining(['hidden', 'md:flex']))
  })

  it('navega al hacer clic', async () => {
    const router = await createTestRouter('/')
    const wrapper = mount(SideNav, { props: { items }, global: { plugins: [router] } })
    await wrapper.findAll('a')[1]?.trigger('click')
    await new Promise((resolve) => setTimeout(resolve))
    expect(router.currentRoute.value.path).toBe('/productos')
  })
})
