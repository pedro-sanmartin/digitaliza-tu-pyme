import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { documentTitle, focusPageHeading, installRouteEffects } from './effects'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('documentTitle (criterio 8)', () => {
  it('título de la pantalla + nombre de la app; sin título, solo la app', () => {
    expect(documentTitle('Pedidos')).toBe('Pedidos · DigitalizaTuPyme')
    expect(documentTitle()).toBe('DigitalizaTuPyme')
  })
})

describe('focusPageHeading (criterio 8)', () => {
  it('enfoca el h1 y lo hace enfocable sin sumarlo al orden de tabulación', () => {
    document.body.innerHTML = '<main id="contenido" tabindex="-1"><h1>Pedidos</h1></main>'
    focusPageHeading()
    const heading = document.querySelector('h1')
    expect(document.activeElement).toBe(heading)
    expect(heading?.getAttribute('tabindex')).toBe('-1')
  })

  it('sin h1, enfoca main', () => {
    document.body.innerHTML = '<main id="contenido" tabindex="-1"><p>x</p></main>'
    focusPageHeading()
    expect(document.activeElement?.id).toBe('contenido')
  })
})

describe('installRouteEffects', () => {
  it('cambia el título en cada navegación y mueve el foco solo después de la primera carga', async () => {
    const Page = (title: string) => defineComponent({ render: () => h('h1', title) })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/a', component: Page('A'), meta: { title: 'Pantalla A' } },
        { path: '/b', component: Page('B'), meta: { title: 'Pantalla B' } },
      ],
    })
    installRouteEffects(router)
    const wrapper = mount(defineComponent({ render: () => h(RouterView) }), {
      global: { plugins: [router] },
      attachTo: document.body,
    })

    await router.push('/a')
    await new Promise((resolve) => setTimeout(resolve))
    expect(document.title).toBe('Pantalla A · DigitalizaTuPyme')
    expect(document.activeElement).toBe(document.body)

    await router.push('/b')
    await new Promise((resolve) => setTimeout(resolve))
    expect(document.title).toBe('Pantalla B · DigitalizaTuPyme')
    expect(document.activeElement?.textContent).toBe('B')
    wrapper.unmount()
  })
})
