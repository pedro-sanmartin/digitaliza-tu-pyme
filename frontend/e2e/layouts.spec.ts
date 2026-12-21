import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { e2eUser, type E2EScenario } from './api-server'
import { allowHttpErrors, expect, test } from './fixtures'
import { expectAccessibleLayout, login, NO_SESSION, waitForFonts } from './helpers'

/** Spec 0D-1 contra la API real: shell de tienda, navegación, Mi cuenta, onboarding, shell público y 404. */

const CAPTURES = resolve(import.meta.dirname, '../../docs/capturas/0D-1')

test.use(allowHttpErrors(NO_SESSION))

/** Entra con el usuario del escenario y espera el dashboard. */
async function enterStore(page: Page, scenario: E2EScenario): Promise<void> {
  await page.goto('/login')
  await login(page, e2eUser(scenario).email)
  await expect(page).toHaveURL('/dashboard')
  await expect(page.getByRole('heading', { level: 1, name: `Hola, ${e2eUser(scenario).name}` })).toBeVisible()
}

const mainNav = (page: Page) => page.getByRole('navigation', { name: 'Navegación principal' })
const currentItem = (page: Page) => mainNav(page).locator('a[aria-current="page"]')

test('móvil (390 px): barra inferior con 4 ítems, header por pantalla y secciones hijas (criterios 1 y 3)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enterStore(page, 'nav-movil')

  await expect(page.getByRole('banner')).toContainText('Mi tienda')
  await expect(mainNav(page).getByRole('link')).toHaveText(['Inicio', 'Productos', 'Pedidos', 'Mi cuenta'])
  await expect(currentItem(page)).toHaveText('Inicio')
  await expect(page.locator('aside')).toBeHidden()

  await mainNav(page).getByRole('link', { name: 'Productos' }).click()
  await expect(page).toHaveURL('/productos')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mis productos')
  await expect(currentItem(page)).toHaveText('Productos')

  // Inventario se abre desde Productos y sigue marcando Productos (decisión 2.a).
  await page.getByRole('link', { name: 'Ver inventario' }).click()
  await expect(page).toHaveURL('/inventario')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inventario')
  await expect(currentItem(page)).toHaveText('Productos')

  await page.getByRole('link', { name: 'Volver al inicio' }).click()
  await expect(page).toHaveURL('/dashboard')

  // Reportes se abre desde Inicio y marca Inicio.
  await page.getByRole('link', { name: 'Ver reportes' }).click()
  await expect(page).toHaveURL('/reportes')
  await expect(currentItem(page)).toHaveText('Inicio')

  await mainNav(page).getByRole('link', { name: 'Pedidos' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pedidos')
  await expect(page).toHaveTitle('Pedidos · DigitalizaTuPyme')

  // La barra fija no tapa el final del contenido.
  const navBox = await mainNav(page).boundingBox()
  await expect(page.getByRole('region', { name: 'Listado de pedidos' })).toHaveAttribute('aria-busy', 'false')
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const contentBox = await page.getByRole('region', { name: 'Acciones de pedidos' }).boundingBox()
  expect(navBox && contentBox && contentBox.y + contentBox.height <= navBox.y).toBe(true)
})

test('escritorio (1440 px): barra lateral con todas las secciones, foco y título al navegar (criterios 2, 3 y 8)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await enterStore(page, 'nav-escritorio')

  await expect(mainNav(page).getByRole('link')).toHaveText(['Inicio', 'Productos', 'Inventario', 'Pedidos', 'Reportes', 'Mi cuenta'])
  await expect(page.getByRole('link', { name: 'Volver al inicio' })).toBeHidden()

  const sections = [
    ['Productos', '/productos', 'Mis productos'],
    ['Inventario', '/inventario', 'Inventario'],
    ['Pedidos', '/pedidos', 'Pedidos'],
    ['Reportes', '/reportes', 'Reportes'],
    ['Mi cuenta', '/cuenta', 'Mi cuenta'],
  ] as const
  for (const [label, path, title] of sections) {
    await mainNav(page).getByRole('link', { name: label }).click()
    await expect(page).toHaveURL(path)
    const heading = page.getByRole('heading', { level: 1 })
    await expect(heading).toHaveText(title)
    await expect(heading).toBeFocused()
    await expect(currentItem(page)).toHaveText(label)
    await expect(page).toHaveTitle(`${title} · DigitalizaTuPyme`)
  }

  // Tablet (768 px): ya hay barra lateral y no barra inferior; nunca ambas.
  await page.setViewportSize({ width: 768, height: 1024 })
  await expect(page.locator('aside')).toBeVisible()
  await expect(mainNav(page)).toHaveCount(1)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)

  // Onboarding: layout de enfoque, sin navegación (decisión 5.a). Las cuentas E2E tienen la tienda en el paso 2.
  await page.goto('/onboarding')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Elige los colores de tu tienda')
  await expect(page.getByRole('navigation')).toHaveCount(0)
})

test('Mi cuenta muestra los datos y cierra la sesión (criterio 5)', async ({ page }) => {
  const user = e2eUser('cuenta')
  await enterStore(page, 'cuenta')
  await mainNav(page).getByRole('link', { name: 'Mi cuenta' }).click()
  // Desde 4D-1 el nombre se edita en "Tus datos"; el correo se muestra como texto.
  await expect(page.getByRole('textbox', { name: 'Nombre', exact: true })).toHaveValue(user.name)
  await expect(page.getByText(user.email)).toBeVisible()

  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page).toHaveURL('/login')
  await page.goto('/cuenta')
  await expect(page).toHaveURL('/login?redirect=/cuenta')
})

test('landing en 390 px: el header oculta "Iniciar sesión" (mockup) y la página mantiene el acceso', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('banner').getByRole('link', { name: 'Iniciar sesión' })).toBeHidden()
  await page.getByRole('main').getByRole('link', { name: 'Inicia sesión' }).click()
  await expect(page).toHaveURL('/login')
})

test.describe('404 (criterio 7)', () => {
  test('sin sesión: mensaje claro y "Volver al inicio" a la landing', async ({ page }) => {
    await page.goto('/esta/pagina/no-existe')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('No encontramos esta página')
    await expect(page).toHaveTitle('Página no encontrada · DigitalizaTuPyme')
    await expect(page.getByRole('banner').getByRole('link', { name: 'Iniciar sesión' })).toBeVisible()
    await page.getByRole('link', { name: 'Volver al inicio' }).click()
    await expect(page).toHaveURL('/')
  })

  test('con sesión: "Volver al inicio" e "Ir a mi tienda" llevan al dashboard', async ({ page }) => {
    await enterStore(page, 'no-encontrado')
    await page.goto('/productos/no-existe')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('No encontramos esta página')
    await expect(page.getByRole('link', { name: 'Ir a mi tienda' })).toHaveAttribute('href', '/dashboard')
    await page.getByRole('link', { name: 'Volver al inicio' }).click()
    await expect(page).toHaveURL('/dashboard')
  })
})

test('teclado: "Saltar al contenido" es lo primero y lleva a main (criterio 4)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await enterStore(page, 'teclado')
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  // Desde 2C-1 el saludo se ve mientras carga el resumen: se espera el contenido antes de usar el teclado.
  await expect(page.getByRole('link', { name: 'Continuar configuración' })).toBeVisible()

  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Saltar al contenido' })
  await expect(skip).toBeFocused()
  await expect(skip).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.locator('main#contenido')).toBeFocused()

  // Desde main, Tab sigue por el contenido, no vuelve al header. Desde 5A-2 los accesos rápidos van junto al
  // saludo, así que el orden sigue el visual: los tres accesos y luego la tarjeta del onboarding a medias
  // (las cuentas E2E tienen la tienda en el paso 2).
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Agregar producto' })).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Ver reportes' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Continuar configuración' })).toBeFocused()
})

const VIEWPORTS = [
  { name: '1920', width: 1920, height: 950, user: 'capturas-1920' },
  { name: '1440', width: 1440, height: 780, user: 'capturas-1440' },
  { name: '390', width: 390, height: 844, user: 'capturas-390' },
] as const

for (const viewport of VIEWPORTS) {
  test(`a ${viewport.width} px: axe, sin scroll horizontal y capturas (criterio 9)`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    const shot = async (screen: string) => {
      await waitForFonts(page)
      await expectAccessibleLayout(page)
      await page.screenshot({ path: `${CAPTURES}/${screen}-${viewport.name}.png`, fullPage: true })
    }

    // Shell público sin sesión.
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await shot('landing')
    await page.goto('/no-existe')
    await expect(page.getByRole('heading', { level: 1, name: 'No encontramos esta página' })).toBeVisible()
    await shot('404')

    // Shell de tienda.
    await enterStore(page, viewport.user)
    await shot('inicio')
    await mainNav(page).getByRole('link', { name: 'Pedidos' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Pedidos' })).toBeVisible()
    await shot('pedidos')
    await mainNav(page).getByRole('link', { name: 'Mi cuenta' }).click()
    await expect(page.getByText(e2eUser(viewport.user).email)).toBeVisible()
    await shot('cuenta')
    await page.goto('/onboarding')
    await expect(page.getByRole('heading', { level: 1, name: 'Elige los colores de tu tienda' })).toBeVisible()
    await shot('onboarding')
  })
}
