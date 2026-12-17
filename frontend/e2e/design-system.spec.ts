import { resolve } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

const CAPTURES = resolve(import.meta.dirname, '../../docs/capturas/0A-1')

const VIEWPORTS = [
  { name: '1920', width: 1920, height: 950 },
  { name: '1440', width: 1440, height: 780 },
  { name: '390', width: 390, height: 844 },
] as const

async function openDesignSystem(page: Page): Promise<void> {
  await page.goto('/design-system')
  await expect(page.getByRole('heading', { level: 1, name: 'Sistema de diseño' })).toBeVisible()
  // fonts.ready puede resolverse antes de que empiecen a cargar las caras usadas más abajo:
  // se espera a que las 3 familias estén cargadas y no quede ninguna cargando.
  await page.waitForFunction(async () => {
    await document.fonts.ready
    const families = ['Poppins', 'Instrument Sans', 'Spline Sans Mono']
    const faces = [...document.fonts]
    return (
      document.fonts.status === 'loaded' &&
      families.every((family) => faces.some((face) => face.family.replace(/"/g, '') === family && face.status === 'loaded'))
    )
  })
}

/** Elementos cuyo borde derecho sale de la ventana (para diagnosticar el scroll horizontal). */
async function overflowingElements(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const viewport = document.documentElement.clientWidth
    const found: string[] = []
    for (const element of document.querySelectorAll('body *')) {
      const box = element.getBoundingClientRect()
      if (box.width > 0 && box.right > viewport + 0.5) {
        const text = (element.textContent ?? '').trim().slice(0, 40)
        found.push(`${element.tagName.toLowerCase()} right=${Math.round(box.right)} "${text}"`)
      }
    }
    return found.slice(-8)
  })
}

test.describe('/design-system (spec 0A-1)', () => {
  for (const viewport of VIEWPORTS) {
    test(`a ${viewport.width}×${viewport.height}: fuentes, sin scroll horizontal, axe y captura`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height })
      const fontResponses: string[] = []
      page.on('response', (response) => {
        if (response.url().includes('/fonts/') && response.ok()) fontResponses.push(response.url())
      })

      await openDesignSystem(page)

      // Criterio 8: las 3 familias cargan desde el propio origen
      const fontsLoaded = await page.evaluate(() => ({
        poppins: document.fonts.check('400 16px "Poppins"'),
        instrument: document.fonts.check('700 16px "Instrument Sans"'),
        mono: document.fonts.check('400 16px "Spline Sans Mono"'),
      }))
      expect(fontsLoaded).toEqual({ poppins: true, instrument: true, mono: true })
      expect(fontResponses.every((url) => url.startsWith('http://localhost'))).toBe(true)

      // Criterio 10: sin scroll horizontal de página
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `Elementos que desbordan: ${(await overflowingElements(page)).join(' | ')}`).toBeLessThanOrEqual(0)

      // Accesibilidad WCAG 2.1 AA: sin violaciones serias ni críticas
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      const serious = results.violations
        .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
        .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`)
      expect(serious).toEqual([])

      await page.screenshot({ path: `${CAPTURES}/design-system-${viewport.name}.png`, fullPage: true })
    })
  }

  test('los colores muestran el valor real de los tokens', async ({ page }) => {
    await openDesignSystem(page)
    const primary = page.getByRole('listitem').filter({ has: page.getByText('primary', { exact: true }) })
    await expect(primary.getByText('#1E3A8A')).toBeVisible()
    const onSecondary = page.getByRole('listitem').filter({ has: page.getByText('on-secondary', { exact: true }) })
    await expect(onSecondary.getByText('#002113')).toBeVisible()
  })

  test('teclado: Tab llega al botón principal, el foco es visible y Enter lo activa', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 780 })
    await openDesignSystem(page)
    const target = page.getByRole('button', { name: 'Crear mi tienda gratis' })
    for (let i = 0; i < 40; i += 1) {
      await page.keyboard.press('Tab')
      if (await target.evaluate((element) => element === document.activeElement)) break
    }
    await expect(target).toBeFocused()
    const outline = await target.evaluate((element) => {
      const style = getComputedStyle(element)
      return { style: style.outlineStyle, width: Number.parseFloat(style.outlineWidth) }
    })
    expect(outline.style).not.toBe('none')
    expect(outline.width).toBeGreaterThanOrEqual(2)
    await target.screenshot({ path: `${CAPTURES}/boton-foco.png` })

    await page.keyboard.press('Enter')
    await expect(page.getByText('Clics en «Crear mi tienda gratis»: 1')).toBeVisible()
  })

  test('estados de botón: hover, cargando y deshabilitado', async ({ page }) => {
    await openDesignSystem(page)
    const primary = page.getByRole('button', { name: 'Crear mi tienda gratis' })
    await primary.hover()
    await expect(primary).toHaveCSS('background-color', 'rgb(190, 255, 219)') // secondary-container
    await primary.screenshot({ path: `${CAPTURES}/boton-hover.png` })

    const save = page.getByRole('button', { name: 'Guardar cambios' })
    await save.click()
    await expect(save).toHaveAttribute('aria-busy', 'true')
    await expect(save).toBeDisabled()
    await expect(save).not.toHaveAttribute('aria-busy', 'true', { timeout: 5_000 })
    await expect(save).toBeEnabled()

    await expect(page.getByRole('button', { name: 'Deshabilitado' }).first()).toBeDisabled()
  })

  test('campos: label asociado, error con aria-invalid y v-model', async ({ page }) => {
    await openDesignSystem(page)
    const email = page.getByLabel('Correo')
    await expect(email).toHaveAttribute('aria-invalid', 'true')
    await expect(email).toHaveAccessibleDescription('Ingresa un correo válido, por ejemplo nombre@correo.cl.')

    const name = page.getByLabel('Nombre de tu negocio')
    await name.fill('Panadería Doña Rosa')
    await expect(name).toHaveValue('Panadería Doña Rosa')
    await expect(page.getByLabel('Plan actual')).toBeDisabled()
  })

  test('estado de error: Reintentar funciona', async ({ page }) => {
    await openDesignSystem(page)
    await page.getByRole('button', { name: 'Reintentar' }).click()
    await expect(page.getByText('Reintentos: 1')).toBeVisible()
  })

  test('navegación inferior: visible en 390 px con aria-current y oculta desde md', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openDesignSystem(page)
    const nav = page.getByRole('navigation', { name: 'Navegación de ejemplo' })
    await expect(nav).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Inicio' })).toHaveAttribute('aria-current', 'page')
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1)
    await nav.screenshot({ path: `${CAPTURES}/bottom-nav-390.png` })

    await page.setViewportSize({ width: 1440, height: 780 })
    await expect(nav).toBeHidden()
  })

  test('prefers-reduced-motion desactiva las transiciones', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openDesignSystem(page)
    const duration = await page
      .getByRole('button', { name: 'Ver cómo funciona' })
      .evaluate((element) => Number.parseFloat(getComputedStyle(element).transitionDuration))
    expect(duration).toBeLessThan(0.001)

    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const normal = await page
      .getByRole('button', { name: 'Ver cómo funciona' })
      .evaluate((element) => Number.parseFloat(getComputedStyle(element).transitionDuration))
    expect(normal).toBeCloseTo(0.15)
  })
})
