import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { e2eUser } from './api-server'
import { allowHttpErrors, expect, test } from './fixtures'
import { expectAccessibleLayout, login, NO_SESSION, waitForFonts } from './helpers'

/**
 * Specs 4B-1 y 4C-1 contra la API real con la pasarela WebPay simulada (solo con NODE_ENV=test) y Mercado
 * Pago de demostración. El navegador hace el viaje completo: Mi plan → pasarela → retorno a la API → /cuenta.
 */

const CAPTURES = resolve(import.meta.dirname, '../../docs/capturas/4B-1')
const CAPTURES_MP = resolve(import.meta.dirname, '../../docs/capturas/4C-1')
const PASSWORD = 'Verduras frescas del valle 2026'

test.use(allowHttpErrors(NO_SESSION))

const myPlan = (page: Page) => page.locator('#mi-plan')
const checkout = (page: Page) => myPlan(page).locator('[data-plan-checkout]')
const result = (page: Page) => myPlan(page).locator('[data-payment-result]')
const history = (page: Page) => myPlan(page).locator('[data-payment-history]')

async function loginAs(page: Page, email: string): Promise<void> {
  await page.goto('/login')
  await login(page, email)
  await expect(page).toHaveURL(/\/dashboard/)
}

/** Cuenta nueva con su tienda: Plan Gratuito, con la sesión abierta por el registro. */
async function freeAccount(page: Page): Promise<void> {
  const id = randomUUID().slice(0, 8)
  const register = await page.request.post('/api/v1/auth/register', {
    data: { name: 'Pepe Rojas', email: `e2e-pagos-${id}@pyme.example`, password: PASSWORD, acceptPrivacy: true },
  })
  expect(register.status()).toBe(201)
  const headers = { authorization: `Bearer ${(await register.json()).accessToken as string}` }
  const store = await page.request.post('/api/v1/stores', {
    headers,
    data: { name: `Verdulería ${id}`, category: 'otro', whatsapp: '9 1234 5678' },
  })
  expect(store.status()).toBe(201)
}

/** Elige los meses, paga y llega al formulario de la pasarela simulada. */
async function goToWebpay(page: Page, months: string, total: string): Promise<void> {
  await checkout(page).getByRole('radio', { name: months, exact: true }).check()
  await expect(checkout(page).locator('[data-checkout-total]')).toContainText(total)
  await checkout(page).getByRole('button', { name: 'Pagar con WebPay' }).click()
  await expect(page.getByRole('heading', { name: 'WebPay simulado' })).toBeVisible()
  await expect(page.locator('main')).toContainText(total.split(' ')[0] as string)
}

test('contratar desde el Plan Gratuito: pago aprobado y plan activo (criterios 2 y 5)', async ({ page }) => {
  await freeAccount(page)
  await page.goto('/cuenta')
  await expect(checkout(page)).toContainText('no se cobra dinero real.')
  await expect(history(page)).toHaveCount(0)

  await goToWebpay(page, '3 meses', '$29.970 por 3 meses')
  await page.getByRole('button', { name: 'Pagar', exact: true }).click()

  await expect(page).toHaveURL('/cuenta#mi-plan')
  await expect(result(page)).toHaveAttribute('role', 'status')
  await expect(result(page)).toContainText(/¡Listo! Tu Plan Emprendedor quedó activo hasta el \d+ de \w+ de \d{4}\./)
  await expect(myPlan(page).locator('[data-plan="current"]')).toContainText('Plan Emprendedor')
  await expect(myPlan(page).locator('[data-plan-validity]')).toContainText('Vigente hasta el')
  await expect(myPlan(page).locator('[data-plan="upgrade"]')).toHaveCount(0)
  const payment = history(page).locator('[data-payment]').first()
  await expect(payment).toContainText('Plan Emprendedor · 3 meses · $29.970')
  await expect(payment).toContainText('Aprobado')

  await result(page).getByRole('button', { name: 'Cerrar el aviso del pago' }).click()
  await expect(result(page)).toHaveCount(0)
  // Al recargar no vuelve a aparecer: el resultado se quitó de la URL.
  await page.reload()
  await expect(myPlan(page).locator('[data-plan="current"]')).toContainText('Plan Emprendedor')
  await expect(result(page)).toHaveCount(0)
})

test('anular en WebPay: vuelve sin cambios y queda como anulado (criterios 3 y 5)', async ({ page }) => {
  await freeAccount(page)
  await page.goto('/cuenta')
  await goToWebpay(page, '1 mes', '$9.990 por 1 mes')
  await page.getByRole('button', { name: 'Anular' }).click()

  await expect(page).toHaveURL('/cuenta#mi-plan')
  await expect(result(page)).toHaveAttribute('role', 'alert')
  await expect(result(page)).toContainText('Anulaste el pago. No se hizo ningún cobro.')
  await expect(myPlan(page).locator('[data-plan="current"]')).toContainText('Plan Gratuito')
  await expect(history(page).locator('[data-payment]').first()).toContainText('Anulado')
})

test('pago rechazado: no cambia el plan y se puede reintentar (criterios 3 y 5)', async ({ page }) => {
  await freeAccount(page)
  await page.goto('/cuenta')
  await goToWebpay(page, '6 meses', '$59.940 por 6 meses')
  await page.getByRole('button', { name: 'Rechazar el pago' }).click()

  await expect(page).toHaveURL('/cuenta#mi-plan')
  await expect(result(page)).toContainText('Tu pago fue rechazado. No se hizo ningún cobro; puedes intentarlo de nuevo.')
  await expect(myPlan(page).locator('[data-plan="current"]')).toContainText('Plan Gratuito')
  await expect(history(page).locator('[data-payment]').first()).toContainText('Rechazado')
  await expect(checkout(page).getByRole('button', { name: 'Pagar con WebPay' })).toBeEnabled()
})

test('renovar el Plan Emprendedor por vencer: los meses se suman al término (criterios 2 y 5)', async ({ page }) => {
  await loginAs(page, e2eUser('pago-renovar').email)
  await page.goto('/cuenta')
  await expect(checkout(page)).toContainText('Renovar tu Plan Emprendedor')
  await expect(myPlan(page).locator('[data-plan-validity]')).toContainText('quedan 2 días')

  await goToWebpay(page, '1 mes', '$9.990 por 1 mes')
  await page.getByRole('button', { name: 'Pagar', exact: true }).click()

  await expect(page).toHaveURL('/cuenta#mi-plan')
  await expect(result(page)).toContainText('¡Listo! Tu Plan Emprendedor quedó activo hasta el')
  await expect(myPlan(page).locator('[data-plan-validity]')).toContainText(/quedan 3[0-3] días/)
  await expect(myPlan(page).locator('[data-plan-notice]')).toHaveCount(0)
})

test('"Mejorar plan" y "Conocer el plan" llevan a Mi plan (criterio 5)', async ({ page }) => {
  await freeAccount(page)
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'Mejorar plan' }).click()
  const upgrade = page.getByRole('dialog', { name: 'Más productos con el Plan Emprendedor' })
  await expect(upgrade).toContainText('Contrátalo desde Mi plan y paga con WebPay.')
  await expect(upgrade).not.toContainText(/muy pronto/i)
  await upgrade.getByRole('link', { name: 'Ver mi plan' }).click()
  await expect(page).toHaveURL('/cuenta#mi-plan')
  await expect(checkout(page)).toBeVisible()

  await page.goto('/reportes')
  await page
    .getByRole('group', { name: 'Período del reporte' })
    .getByRole('button', { name: 'Mes anterior, disponible en el Plan Emprendedor', exact: true })
    .click()
  const know = page.getByRole('dialog', { name: 'Conoce el Plan Emprendedor' })
  await expect(know).toContainText('Contrátalo desde Mi plan y paga con WebPay.')
  await know.getByRole('link', { name: 'Ver mi plan' }).click()
  await expect(page).toHaveURL('/cuenta#mi-plan')
  await expect(checkout(page)).toBeVisible()
})

/** Elige los meses, toca "Pagar con Mercado Pago" y llega a la página de demostración. */
async function goToMercadoPago(page: Page, months: string, total: string): Promise<void> {
  await checkout(page).getByRole('radio', { name: months, exact: true }).check()
  await expect(checkout(page).locator('[data-checkout-total]')).toContainText(total)
  await checkout(page).getByRole('button', { name: 'Pagar con Mercado Pago' }).click()
  await expect(page.getByRole('heading', { name: 'Pagar con Mercado Pago' })).toBeVisible()
  await expect(page.locator('main')).toContainText('no se cobra dinero real')
  await expect(page.locator('main')).toContainText(total.split(' ')[0] as string)
}

test('Mercado Pago (demostración): contratar desde el gratuito y volver con el plan activo (spec 4C-1, criterios 2 y 5)', async ({
  page,
}) => {
  await freeAccount(page)
  await page.goto('/cuenta')
  await goToMercadoPago(page, '3 meses', '$29.970 por 3 meses')
  await page.getByRole('button', { name: 'Pagar', exact: true }).click()

  await expect(page).toHaveURL('/cuenta#mi-plan')
  await expect(result(page)).toContainText(/¡Listo! Tu Plan Emprendedor quedó activo hasta el \d+ de \w+ de \d{4}\./)
  await expect(myPlan(page).locator('[data-plan="current"]')).toContainText('Plan Emprendedor')
  const payment = history(page).locator('[data-payment]').first()
  await expect(payment).toHaveAttribute('data-gateway', 'mercadopago')
  await expect(payment).toContainText('Mercado Pago · Tarjeta terminada en 4242')
  await expect(payment).toContainText('Aprobado')
})

test('Mercado Pago (demostración): volver sin pagar o rechazar no cambia el plan (spec 4C-1, criterios 2 y 5)', async ({ page }) => {
  await freeAccount(page)
  await page.goto('/cuenta')
  await goToMercadoPago(page, '1 mes', '$9.990 por 1 mes')
  await page.getByRole('button', { name: 'Volver sin pagar' }).click()
  await expect(page).toHaveURL('/cuenta#mi-plan')
  await expect(result(page)).toContainText('Anulaste el pago. No se hizo ningún cobro.')
  await expect(history(page).locator('[data-payment]').first()).toContainText('Anulado')

  await goToMercadoPago(page, '1 mes', '$9.990 por 1 mes')
  await page.getByRole('button', { name: 'Rechazar el pago' }).click()
  await expect(result(page)).toContainText('Tu pago fue rechazado.')
  await expect(myPlan(page).locator('[data-plan="current"]')).toContainText('Plan Gratuito')
  await expect(history(page).locator('[data-payment="rechazado"]')).toHaveCount(1)
})

const VIEWPORTS = [
  { name: '1920', width: 1920, height: 1080 },
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
] as const

for (const viewport of VIEWPORTS) {
  test(`a ${viewport.width} px: axe, sin scroll horizontal y capturas (criterio 7)`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    const shot = async (screen: string) => {
      await waitForFonts(page)
      await expectAccessibleLayout(page)
      await page.screenshot({ path: `${CAPTURES}/${screen}-${viewport.name}.png`, fullPage: true })
    }

    await freeAccount(page)
    await page.goto('/cuenta')
    await checkout(page).scrollIntoViewIfNeeded()
    await shot('mi-plan-contratar')

    await goToWebpay(page, '12 meses', '$119.880 por 12 meses')
    await page.getByRole('button', { name: 'Pagar', exact: true }).click()
    await expect(result(page)).toContainText('¡Listo!')
    await expect(history(page)).toContainText('Aprobado')
    await shot('mi-plan-pago-aprobado')
  })
}

for (const viewport of VIEWPORTS) {
  test(`Mercado Pago a ${viewport.width} px: axe, sin scroll horizontal y capturas (spec 4C-1, criterio 6)`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    const shot = async (screen: string) => {
      await waitForFonts(page)
      await expectAccessibleLayout(page)
      await page.screenshot({ path: `${CAPTURES_MP}/${screen}-${viewport.name}.png`, fullPage: true })
    }

    await freeAccount(page)
    await page.goto('/cuenta')
    await checkout(page).getByRole('button', { name: 'Pagar con Mercado Pago' }).scrollIntoViewIfNeeded()
    await shot('mi-plan-dos-medios')

    await goToMercadoPago(page, '6 meses', '$59.940 por 6 meses')
    await shot('mercadopago-demostracion')

    await page.getByRole('button', { name: 'Pagar', exact: true }).click()
    await expect(result(page)).toContainText('¡Listo!')
    await history(page).scrollIntoViewIfNeeded()
    await shot('mi-plan-pagado-mercadopago')
  })
}
