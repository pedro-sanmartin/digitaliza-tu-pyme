import type { Page } from '@playwright/test'
import { GA_FRONTEND_PORT, GA_TEST_ID } from './api-server'
import { expect, test } from './fixtures'
import { axe, describeViolation } from './helpers'

/**
 * Spec 5B-1: GA4 solo con consentimiento. Sin ID no hay banner ni scripts de terceros; con ID,
 * nada se carga hasta aceptar, y rechazar no carga nada. Google se intercepta con un script vacío:
 * la prueba no sale a internet.
 */

const GA_ORIGIN = `http://localhost:${GA_FRONTEND_PORT}`

/** Intercepta Google Tag Manager y devuelve la lista de solicitudes que recibió. */
async function trackGoogle(page: Page): Promise<string[]> {
  const requests: string[] = []
  await page.route(/googletagmanager\.com|google-analytics\.com/, async (route) => {
    requests.push(route.request().url())
    await route.fulfill({ status: 200, contentType: 'text/javascript', body: '' })
  })
  return requests
}

/** Eventos `page_view` que la app dejó en el dataLayer de gtag. */
function pageViews(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    ((window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? [])
      .map((entry) => Array.from(entry))
      .filter((args) => args[0] === 'event' && args[1] === 'page_view')
      .map((args) => (args[2] as { page_location: string }).page_location),
  )
}

const banner = (page: Page) => page.getByRole('region', { name: '¿Aceptas cookies de analítica?' })

test('sin ID de GA4 no hay banner, ni botón de preferencias, ni solicitudes a Google', async ({ page }) => {
  const google = await trackGoogle(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(banner(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Preferencias de cookies' })).toHaveCount(0)
  expect(google).toEqual([])
})

test('con ID: nada se carga antes de elegir; rechazar no carga nada y se recuerda', async ({ page }) => {
  const google = await trackGoogle(page)
  await page.goto(`${GA_ORIGIN}/`)
  await expect(banner(page)).toBeVisible()
  expect(google).toEqual([])

  await banner(page).getByRole('button', { name: 'Rechazar' }).click()
  await expect(banner(page)).toHaveCount(0)
  expect(await page.evaluate((id) => (window as unknown as Record<string, unknown>)[`ga-disable-${id}`], GA_TEST_ID)).toBe(true)
  await page.goto(`${GA_ORIGIN}/privacidad`)
  await expect(banner(page)).toHaveCount(0)
  expect(google).toEqual([])

  // El pie permite cambiar la elección: el banner vuelve y toma el foco.
  await page.getByRole('button', { name: 'Preferencias de cookies' }).click()
  await expect(banner(page)).toBeFocused()
})

test('con ID: aceptar carga gtag una vez y registra las visitas sin la consulta de la URL', async ({ page }) => {
  const google = await trackGoogle(page)
  await page.goto(`${GA_ORIGIN}/?origen=prueba`)
  await banner(page).getByRole('button', { name: 'Aceptar' }).click()
  await expect(banner(page)).toHaveCount(0)
  await expect.poll(() => google.length).toBe(1)
  expect(google[0]).toContain(`id=${GA_TEST_ID}`)
  await expect.poll(() => pageViews(page)).toEqual([`${GA_ORIGIN}/`])

  await page.getByRole('navigation', { name: 'Enlaces legales' }).getByRole('link', { name: 'Privacidad' }).click()
  await expect(page).toHaveURL(/\/privacidad$/)
  await expect.poll(() => pageViews(page)).toEqual([`${GA_ORIGIN}/`, `${GA_ORIGIN}/privacidad`])

  // Al volver, la elección se recuerda: sin banner y gtag se carga de nuevo en la página nueva.
  await page.reload()
  await expect(banner(page)).toHaveCount(0)
  await expect.poll(() => google.length).toBe(2)
})

test('el banner es accesible y no tapa el contenido ni el pie en el celular (390 px)', async ({ page }) => {
  await trackGoogle(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${GA_ORIGIN}/`)
  await expect(banner(page)).toBeVisible()
  const { violations } = await axe(page).analyze()
  expect(violations.map(describeViolation)).toEqual([])
  const box = await banner(page).boundingBox()
  expect(box && box.height).toBeLessThan(844 / 2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  // Al final de la página, el pie con los enlaces legales queda sobre el banner, no debajo.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const legal = page.getByRole('navigation', { name: 'Enlaces legales' })
  await expect.poll(async () => ((await legal.boundingBox())?.y ?? 0) + ((await legal.boundingBox())?.height ?? 0)).toBeLessThanOrEqual(
    (await banner(page).boundingBox())?.y ?? 0,
  )
  // Al elegir, la página deja de reservar ese espacio.
  await banner(page).getByRole('button', { name: 'Rechazar' }).click()
  expect(await page.evaluate(() => getComputedStyle(document.body).paddingBottom)).toBe('0px')
})
