import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { DEMO_ACCOUNT, e2eUser } from './api-server'
import { allowHttpErrors, expect, test } from './fixtures'
import { expectAccessibleLayout, login, NO_SESSION, waitForFonts } from './helpers'

/** Spec 4A-1 contra la API real: "Mi plan" en /cuenta y los avisos de plan de la campana. */

const CAPTURES = resolve(import.meta.dirname, '../../docs/capturas/4A-1')
const PASSWORD = 'Verduras frescas del valle 2026'

test.use(allowHttpErrors(NO_SESSION))

const myPlan = (page: Page) => page.locator('#mi-plan')
const bell = (page: Page) => page.getByRole('button', { name: /^Avisos/ })
const bellPanel = (page: Page) => page.getByRole('region', { name: 'Avisos' })

/** "22 de diciembre": el día de Chile `offset` días desde hoy, como lo escribe la app. */
function chileDayMonth(offset: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date())
  const date = new Date(`${today}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + offset)
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(date)
}

async function loginAs(page: Page, email: string, password?: string): Promise<void> {
  await page.goto('/login')
  await login(page, email, password)
  await expect(page).toHaveURL(/\/(dashboard|onboarding)/)
}

/** Cuenta nueva con su tienda: queda en el Plan Gratuito, con la sesión abierta por el registro. */
async function freeAccount(page: Page): Promise<void> {
  const id = randomUUID().slice(0, 8)
  const email = `e2e-planes-${id}@pyme.example`
  const register = await page.request.post('/api/v1/auth/register', {
    data: { name: 'Pepe Rojas', email, password: PASSWORD, acceptPrivacy: true },
  })
  expect(register.status()).toBe(201)
  const headers = { authorization: `Bearer ${(await register.json()).accessToken as string}` }
  const store = await page.request.post('/api/v1/stores', {
    headers,
    data: { name: `Verdulería ${id}`, category: 'otro', whatsapp: '9 1234 5678' },
  })
  expect(store.status()).toBe(201)
}

test('GET /plans es pública y trae los dos planes (criterio 1)', async ({ request }) => {
  const res = await request.get('/api/v1/plans')
  expect(res.status()).toBe(200)
  const { plans } = (await res.json()) as { plans: { code: string; monthlyPriceClp: number; productLimit: number | null }[] }
  expect(plans.map((plan) => [plan.code, plan.monthlyPriceClp, plan.productLimit])).toEqual([
    ['gratuito', 0, 100],
    ['emprendedor', 9990, null],
  ])
})

test('Mi plan: gratuito con lo que suma el Plan Emprendedor (criterio 7)', async ({ page }) => {
  await freeAccount(page)
  await page.goto('/cuenta')
  await expect(myPlan(page).getByRole('heading', { name: 'Mi plan' })).toBeVisible()
  await expect(myPlan(page).locator('[data-plan="current"]')).toContainText('Plan Gratuito')
  await expect(myPlan(page).locator('[data-plan="current"]')).toContainText('Gratis')
  await expect(myPlan(page).locator('[data-plan-validity]')).toHaveText('Sin fecha de término')
  await expect(myPlan(page)).toContainText('Hasta 100 productos en tu catálogo')
  await expect(myPlan(page).locator('[data-plan-notice]')).toHaveCount(0)
  const upgrade = myPlan(page).locator('[data-plan="upgrade"]')
  await expect(upgrade).toContainText('Plan Emprendedor · $9.990 al mes')
  await expect(upgrade).toContainText('Productos sin límite')
  // Spec 4B-1: se contrata desde Mi plan, sin "muy pronto".
  await expect(upgrade).not.toContainText(/muy pronto/i)
  await expect(myPlan(page).locator('[data-plan-checkout]')).toContainText('Pagar con WebPay')
  // Sin avisos de plan ni de stock, la campana no suma nada.
  await expect(bell(page)).toHaveAccessibleName('Avisos: 0')
})

test('Mi plan: Emprendedor sin fecha de término (criterio 7)', async ({ page }) => {
  await loginAs(page, DEMO_ACCOUNT.email, DEMO_ACCOUNT.password)
  await page.goto('/cuenta')
  await expect(myPlan(page).locator('[data-plan="current"]')).toContainText('Plan Emprendedor')
  await expect(myPlan(page).locator('[data-plan="current"]')).toContainText('$9.990 al mes')
  await expect(myPlan(page).locator('[data-plan-validity]')).toHaveText('Sin fecha de término')
  await expect(myPlan(page)).toContainText('Productos sin límite')
  await expect(myPlan(page)).toContainText('Descarga de tus ventas en Excel')
  await expect(myPlan(page).locator('[data-plan="upgrade"]')).toHaveCount(0)
  await expect(myPlan(page).locator('[data-plan-notice]')).toHaveCount(0)
})

test('por vencer: aviso en la campana que lleva a Mi plan (criterio 7)', async ({ page }) => {
  await loginAs(page, e2eUser('plan-por-vencer').email)
  const notice = `Tu Plan Emprendedor vence en 2 días (${chileDayMonth(2)})`

  await expect(bell(page)).toHaveAccessibleName('Avisos: 1')
  await bell(page).click()
  await expect(bellPanel(page)).toContainText('Tu plan')
  await expect(bellPanel(page)).toContainText('Stock')
  const link = bellPanel(page).getByRole('link', { name: notice })
  await expect(link).toBeVisible()
  await link.click()

  await expect(page).toHaveURL('/cuenta#mi-plan')
  await expect(myPlan(page).locator('[data-plan="current"]')).toContainText('Plan Emprendedor')
  await expect(myPlan(page).locator('[data-plan-validity]')).toHaveText(
    new RegExp(`^\\s*Vigente hasta el ${chileDayMonth(2)} de \\d{4} · quedan 2 días$`),
  )
  await expect(myPlan(page).locator('[data-plan-notice]')).toContainText(notice)
})

test('vencido: de vuelta en el gratuito, con el aviso en la campana y en Mi plan (criterio 7)', async ({ page }) => {
  await loginAs(page, e2eUser('plan-vencido').email)
  const notice = `Tu Plan Emprendedor venció el ${chileDayMonth(-1)}: volviste al Plan Gratuito`

  await expect(bell(page)).toHaveAccessibleName('Avisos: 1')
  await bell(page).click()
  await bellPanel(page).getByRole('link', { name: notice }).click()

  await expect(page).toHaveURL('/cuenta#mi-plan')
  await expect(myPlan(page).locator('[data-plan="current"]')).toContainText('Plan Gratuito')
  await expect(myPlan(page).locator('[data-plan-notice]')).toContainText(notice)
  await expect(myPlan(page).locator('[data-plan-notice]')).toContainText('Tus productos siguen en tu catálogo')
  await expect(myPlan(page).locator('[data-plan="upgrade"]')).toContainText('$9.990 al mes')
})

const VIEWPORTS = [
  { name: '1920', width: 1920, height: 1080 },
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
] as const

for (const viewport of VIEWPORTS) {
  test(`a ${viewport.width} px: axe, sin scroll horizontal y capturas (criterio 8)`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    const shot = async (screen: string, fullPage = true) => {
      await waitForFonts(page)
      await expectAccessibleLayout(page)
      await page.screenshot({ path: `${CAPTURES}/${screen}-${viewport.name}.png`, fullPage })
    }

    await loginAs(page, e2eUser('plan-por-vencer').email)
    await page.goto('/cuenta')
    await expect(myPlan(page).locator('[data-plan-notice]')).toBeVisible()
    await shot('mi-plan-por-vencer')
    await bell(page).click()
    await expect(bellPanel(page)).toContainText('Tu plan')
    await shot('avisos-por-vencer', false)

    await page.context().clearCookies()
    await page.evaluate(() => localStorage.clear())
    await loginAs(page, e2eUser('plan-vencido').email)
    await page.goto('/cuenta')
    await expect(myPlan(page).locator('[data-plan="upgrade"]')).toBeVisible()
    await shot('mi-plan-vencido')
  })
}
