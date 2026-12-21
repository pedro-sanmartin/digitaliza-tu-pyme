import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { DEMO_ACCOUNT } from './api-server'
import { allowHttpErrors, expect, test } from './fixtures'
import { expectAccessibleLayout, login, NO_SESSION, waitForFonts } from './helpers'

/** Spec 2C-1 contra la API real: dashboard P3 con la demo sembrada y con una tienda nueva. */

const CAPTURES = resolve(import.meta.dirname, '../../docs/capturas/2C-1')
const PASSWORD = 'Hallullas del barrio 2026'

test.use(allowHttpErrors(NO_SESSION))

const kpis = (page: Page) => page.getByRole('region', { name: 'Indicadores del día' })
const weekTable = (page: Page) => page.getByRole('table', { name: 'Ventas de los últimos 7 días' })
const recentOrders = (page: Page) => page.getByRole('region', { name: 'Últimos pedidos' })

async function demoLogin(page: Page): Promise<void> {
  await page.goto('/login')
  await login(page, DEMO_ACCOUNT.email, DEMO_ACCOUNT.password)
  await expect(page).toHaveURL('/dashboard')
}

/** Cuenta nueva con su tienda creada por la API: el onboarding queda a medias y sin pedidos. */
async function newStore(page: Page): Promise<string> {
  const id = randomUUID().slice(0, 8)
  const register = await page.request.post('/api/v1/auth/register', {
    data: { name: 'Rosa Pérez', email: `e2e-dashboard-${id}@pyme.example`, password: PASSWORD, acceptPrivacy: true },
  })
  expect(register.status()).toBe(201)
  const headers = { authorization: `Bearer ${(await register.json()).accessToken as string}` }
  const store = await page.request.post('/api/v1/stores', {
    headers,
    data: { name: `Panadería ${id}`, category: 'panaderia', whatsapp: '9 1234 5678' },
  })
  expect(store.status()).toBe(201)
  return id
}

test('la demo muestra sus ventas, pedidos, alertas y accesos rápidos (criterios 1–5)', async ({ page }) => {
  await demoLogin(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Hola, ${DEMO_ACCOUNT.name}`)
  await expect(page.getByText('Así va tu negocio hoy')).toBeVisible()

  await expect(kpis(page)).toContainText('Ventas hoy')
  await expect(kpis(page)).toContainText(/ayer a esta hora/)
  // La demo está en el Plan Emprendedor (spec 3C-1): productos sin límite.
  await expect(kpis(page)).toContainText(/Productos\s*6\s*productos/)
  await expect(kpis(page)).not.toContainText('disponibles')
  await expect(kpis(page).getByRole('link', { name: /Pedidos pendientes/ })).toHaveAttribute('href', '/pedidos')
  await expect(kpis(page).getByRole('link', { name: /Alertas de stock/ })).toHaveAttribute('href', /\/inventario/)
  await expect(page.getByRole('region', { name: /Termina de configurar/ })).toHaveCount(0)

  // 7 días que terminan hoy, con la tabla accesible; 5 pedidos con el cliente abreviado.
  await expect(weekTable(page).locator('tbody tr')).toHaveCount(7)
  await expect(weekTable(page).locator('tbody tr').last()).toContainText('Hoy,')
  const orders = recentOrders(page).getByRole('listitem')
  await expect(orders).toHaveCount(5)
  await expect(orders.first()).toContainText(/^\S+( \p{Lu}\.)? · /u)

  // Spec 3B-2, decisión 4: "Tu vitrina" con el enlace, verla y compartirla.
  const vitrina = page.getByRole('region', { name: 'Tu vitrina' })
  await expect(vitrina.getByRole('textbox', { name: 'Enlace de tu vitrina' })).toHaveValue(/\/t\/panaderia-dona-rosa$/)
  await expect(vitrina.getByRole('link', { name: 'Ver mi vitrina' })).toHaveAttribute('href', /\/t\/panaderia-dona-rosa$/)
  const share = vitrina.getByRole('link', { name: 'Compartir por WhatsApp' })
  await expect(share).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=.*panaderia-dona-rosa/)
  await expect(share).toHaveAttribute('target', '_blank')
  await expect(kpis(page).getByRole('button', { name: 'Mejorar plan' })).toHaveCount(0)

  await page.getByRole('link', { name: 'Agregar producto' }).click()
  await expect(page).toHaveURL('/productos/nuevo')
  await page.goBack()
  await recentOrders(page).getByRole('link', { name: /Ver todos/ }).click()
  await expect(page).toHaveURL('/pedidos')
})

test('una tienda nueva: tarjeta del onboarding, todo en 0 y mensajes vacíos (criterios 3, 4 y 6)', async ({ page }) => {
  await newStore(page)
  await page.goto('/dashboard')

  await expect(page.getByRole('region', { name: /Termina de configurar tu tienda/ })).toBeVisible()
  await expect(kpis(page)).toContainText('$0')
  await expect(kpis(page)).toContainText('Sin ventas ayer a esta hora')
  await expect(kpis(page)).toContainText('Todo con stock')
  await expect(page.getByText('Todavía no tienes ventas en los últimos 7 días.')).toBeVisible()
  await expect(page.getByText('Todavía no tienes pedidos.', { exact: false })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Tu vitrina' })).toHaveCount(0)
  await expect(kpis(page).getByRole('link', { name: /Alertas de stock/ })).toHaveAttribute('href', '/inventario')

  // Plan gratuito: el límite de productos y "Mejorar plan" (la demo está en el Plan Emprendedor desde 3C-1).
  await expect(kpis(page)).toContainText('de 100 disponibles')
  await kpis(page).getByRole('button', { name: 'Mejorar plan' }).click()
  await expect(page.getByRole('dialog', { name: 'Más productos con el Plan Emprendedor' })).toBeVisible()
  await page.getByRole('button', { name: 'Ahora no' }).click()
})

const VIEWPORTS = [
  { name: '1920', width: 1920, height: 1080 },
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
] as const

for (const viewport of VIEWPORTS) {
  test(`a ${viewport.width} px: axe, sin scroll horizontal y capturas (criterio 8)`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    const shot = async (screen: string) => {
      await waitForFonts(page)
      await expectAccessibleLayout(page)
      await page.screenshot({ path: `${CAPTURES}/${screen}-${viewport.name}.png`, fullPage: true })
    }

    await demoLogin(page)
    await expect(recentOrders(page).getByRole('listitem')).toHaveCount(5)
    await shot('dashboard')

    await page.context().clearCookies()
    await page.evaluate(() => localStorage.clear())
    await newStore(page)
    await page.goto('/dashboard')
    await expect(page.getByText('Todavía no tienes ventas en los últimos 7 días.')).toBeVisible()
    await shot('dashboard-vacio')
  })
}
