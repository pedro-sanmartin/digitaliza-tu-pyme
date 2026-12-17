import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { House, Package, ReceiptText } from '@lucide/vue'
import BottomNav from './BottomNav.vue'
import { createTestRouter } from '../testing/router'
import type { NavItem } from './types'

const items: NavItem[] = [
  { label: 'Inicio', icon: House, to: '/' },
  { label: 'Productos', icon: Package, to: '/productos' },
  { label: 'Pedidos', icon: ReceiptText, to: '/pedidos' },
]

describe('BottomNav', () => {
  it('renderiza un nav con etiqueta accesible y un enlace por ítem', async () => {
    const router = await createTestRouter('/')
    const wrapper = mount(BottomNav, { props: { items }, global: { plugins: [router] } })
    expect(wrapper.get('nav').attributes('aria-label')).toBe('Navegación principal')
    expect(wrapper.findAll('a')).toHaveLength(3)
  })

  it('marca solo el ítem de la ruta actual con aria-current="page"', async () => {
    const router = await createTestRouter('/productos')
    const wrapper = mount(BottomNav, { props: { items }, global: { plugins: [router] } })
    const current = wrapper.findAll('a[aria-current="page"]')
    expect(current).toHaveLength(1)
    expect(current[0]?.text()).toBe('Productos')
  })

  it('con activeOn, una ruta hija marca a su sección (Inventario → Productos)', async () => {
    const router = await createTestRouter('/inventario')
    const withChildren: NavItem[] = [
      { label: 'Inicio', icon: House, to: '/', activeOn: ['inicio', 'reportes'] },
      { label: 'Productos', icon: Package, to: '/productos', activeOn: ['productos', 'inventario'] },
    ]
    const wrapper = mount(BottomNav, { props: { items: withChildren }, global: { plugins: [router] } })
    expect(wrapper.findAll('a[aria-current="page"]').map((link) => link.text())).toEqual(['Productos'])
  })

  it('se oculta desde md (solo móvil)', async () => {
    const router = await createTestRouter('/')
    const wrapper = mount(BottomNav, { props: { items }, global: { plugins: [router] } })
    expect(wrapper.get('nav').classes()).toContain('md:hidden')
  })

  it('acepta una etiqueta propia', async () => {
    const router = await createTestRouter('/')
    const wrapper = mount(BottomNav, { props: { items, ariaLabel: 'Menú de la tienda' }, global: { plugins: [router] } })
    expect(wrapper.get('nav').attributes('aria-label')).toBe('Menú de la tienda')
  })
})
