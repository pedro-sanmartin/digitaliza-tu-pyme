import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { documentTitle, focusAnchorTarget, focusPageHeading, installRouteEffects, scrollBehavior, waitForElement } from './effects'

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

    // Solo cambian los parámetros (buscador, filtros): el foco se queda en el campo.
    const input = document.createElement('input')
    document.body.append(input)
    input.focus()
    await router.replace({ path: '/b', query: { buscar: 'Juan' } })
    await new Promise((resolve) => setTimeout(resolve))
    expect(document.activeElement).toBe(input)

    // Otra página de la lista: vuelve al h1, como una pantalla nueva.
    await router.push({ path: '/b', query: { buscar: 'Juan', pagina: '2' } })
    await new Promise((resolve) => setTimeout(resolve))
    expect(document.activeElement?.textContent).toBe('B')
    input.remove()
    wrapper.unmount()
  })
})

describe('focusAnchorTarget (spec 1A-1)', () => {
  it('si el destino tiene un formulario, enfoca su primer campo habilitado', () => {
    document.body.innerHTML =
      '<section id="registro"><h2>Crea tu tienda</h2><input type="hidden"><input id="nombre" disabled><input id="correo"></section>'
    expect(focusAnchorTarget('registro')).toBe(true)
    expect(document.activeElement?.id).toBe('correo')
  })

  it('si no, enfoca el destino sin sumarlo al orden de tabulación; sin destino, devuelve false', () => {
    document.body.innerHTML = '<section id="beneficios"><h2>Beneficios</h2></section>'
    expect(focusAnchorTarget('beneficios')).toBe(true)
    expect(document.activeElement?.id).toBe('beneficios')
    expect(document.activeElement?.getAttribute('tabindex')).toBe('-1')
    expect(focusAnchorTarget('no-existe')).toBe(false)
  })

  it('al navegar a otra pantalla con ancla, el foco va al destino y no al h1', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/login', component: { render: () => h('h1', 'Login') } },
        { path: '/', component: { render: () => h('main', [h('h1', 'Landing'), h('form', { id: 'registro' }, [h('input', { id: 'nombre' })])]) } },
      ],
    })
    installRouteEffects(router)
    const wrapper = mount({ render: () => h(RouterView) }, { global: { plugins: [router] }, attachTo: document.body })
    await router.push('/login')
    await router.push({ path: '/', hash: '#registro' })
    await new Promise((resolve) => setTimeout(resolve))
    expect(document.activeElement?.id).toBe('nombre')
    wrapper.unmount()
  })
})

describe('scrollBehavior', () => {
  it('suave por defecto y sin animación si la persona prefiere menos movimiento', () => {
    const win = (reduce: boolean) => ({ matchMedia: () => ({ matches: reduce }) }) as unknown as Window
    expect(scrollBehavior(win(false))).toBe('smooth')
    expect(scrollBehavior(win(true))).toBe('auto')
  })
})

describe('waitForElement (spec 4B-1)', () => {
  it('devuelve el destino si ya existe o cuando aparece después', async () => {
    document.body.innerHTML = '<section id="ya-esta"></section>'
    expect((await waitForElement('ya-esta'))?.id).toBe('ya-esta')

    const later = waitForElement('mi-plan')
    setTimeout(() => {
      const section = document.createElement('section')
      section.id = 'mi-plan'
      document.body.append(section)
    })
    expect((await later)?.id).toBe('mi-plan')
  })

  it('null si no aparece a tiempo', async () => {
    expect(await waitForElement('no-existe', 20)).toBeNull()
  })
})
