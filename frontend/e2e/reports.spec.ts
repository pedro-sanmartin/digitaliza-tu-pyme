import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { APIRequestContext, Page } from '@playwright/test'
import { DEMO_ACCOUNT, E2E_PASSWORD, e2eUser } from './api-server'
import { allowHttpErrors, expect, test } from './fixtures'
import { expectAccessibleLayout, login, NO_SESSION, waitForFonts } from './helpers'

/** Spec 3C-2 contra la API real: Reportes (P7) con el Plan Emprendedor y con el plan gratuito. */

const CAPTURES = resolve(import.meta.dirname, '../../docs/capturas/3C-2')
const PASSWORD = 'Hallullas del barrio 2026'
const FORBIDDEN_PERIOD = { status: 403, url: /\/api\/v1\/reports\/sales\?period=30d$/ }

test.use(allowHttpErrors(NO_SESSION))

const kpis = (page: Page) => page.getByRole('region', { name: 'Indicadores del período' })
const periods = (page: Page) => page.getByRole('group', { name: 'Período del reporte' })
const period = (page: Page, name: string) => periods(page).getByRole('button', { name, exact: true })
const chartTable = (page: Page) => page.locator('table')
const channels = (page: Page) => page.getByRole('region', { name: 'Ventas por canal' })
const topProducts = (page: Page) => page.getByRole('region', { name: 'Productos más vendidos' })
const actions = (page: Page) => page.getByRole('group', { name: 'Exportar y compartir' }).filter({ visible: true })

/** Hoy en Chile y `days` días antes, como `AAAA-MM-DD`. */
function chileDate(daysAgo = 0): string {
  const date = new Date(Date.now() - daysAgo * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(date)
}

interface StoreAccess {
  headers: { authorization: string }
  slug: string
  products: Record<string, string>
}

async function addProducts(request: APIRequestContext, headers: StoreAccess['headers']): Promise<Record<string, string>> {
  const products: Record<string, string> = {}
  for (const product of [
    { name: 'Marraqueta', priceClp: 1500, stock: 50 },
    { name: 'Hallulla', priceClp: 1200, stock: 50 },
    { name: 'Torta de mil hojas', priceClp: 12000, stock: 5 },
  ]) {
    const res = await request.post('/api/v1/products', { headers, data: { published: true, ...product } })
    expect(res.status()).toBe(201)
    products[product.name] = (await res.json()).product.id as string
  }
  return products
}

/**
 * La tienda del escenario `reportes` (Plan Emprendedor, rehecha sin pedidos en cada corrida por
 * `e2e-users`), con pedidos de los tres canales: dos manuales y uno desde la vitrina.
 */
async function emprendedorStore(page: Page): Promise<StoreAccess> {
  const res = await page.request.post('/api/v1/auth/login', {
    data: { email: e2eUser('reportes').email, password: E2E_PASSWORD },
  })
  expect(res.status()).toBe(200)
  const headers = { authorization: `Bearer ${(await res.json()).accessToken as string}` }
  const products = await addProducts(page.request, headers)
  const manual = async (channel: string, customerName: string, items: [string, number][]) => {
    const order = await page.request.post('/api/v1/orders', {
      headers,
      data: {
        customerName,
        customerPhone: '',
        customerEmail: '',
        channel,
        items: items.map(([name, quantity]) => ({ productId: products[name], quantity })),
      },
    })
    expect(order.status()).toBe(201)
  }
  await manual('tienda_fisica', 'Ana Soto', [['Torta de mil hojas', 1]])
  await manual('whatsapp', 'Luis Rojas', [['Marraqueta', 2]])
  const web = await page.request.post('/api/v1/storefront/e2e-reportes/orders', {
    data: {
      customerName: 'Carla Díaz',
      customerPhone: '9 8765 4321',
      customerEmail: '',
      items: [{ productId: products.Hallulla, quantity: 3 }],
    },
  })
  expect(web.status()).toBe(201)
  return { headers, slug: 'e2e-reportes', products }
}

/** Cuenta nueva del plan gratuito, con un pedido de hoy. */
async function freeStore(page: Page): Promise<StoreAccess> {
  const id = randomUUID().slice(0, 8)
  const register = await page.request.post('/api/v1/auth/register', {
    data: { name: 'Rosa Pérez', email: `e2e-reportes-${id}@pyme.example`, password: PASSWORD, acceptPrivacy: true },
  })
  expect(register.status()).toBe(201)
  const headers = { authorization: `Bearer ${(await register.json()).accessToken as string}` }
  const store = await page.request.post('/api/v1/stores', {
    headers,
    data: { name: `Panadería ${id}`, category: 'panaderia', whatsapp: '9 1234 5678' },
  })
  expect(store.status()).toBe(201)
  const products = await addProducts(page.request, headers)
  const order = await page.request.post('/api/v1/orders', {
    headers,
    data: {
      customerName: 'Ana Soto',
      customerPhone: '',
      customerEmail: '',
      channel: 'whatsapp',
      items: [{ productId: products.Marraqueta, quantity: 4 }],
    },
  })
  expect(order.status()).toBe(201)
  return { headers, slug: (await store.json()).store.slug as string, products }
}

async function demoLogin(page: Page): Promise<void> {
  await page.goto('/login')
  await login(page, DEMO_ACCOUNT.email, DEMO_ACCOUNT.password)
  await expect(page).toHaveURL('/dashboard')
}

test('Plan Emprendedor: indicadores, períodos, rango personalizado, CSV y compartir (criterios 1, 2 y 4)', async ({ page }) => {
  test.slow()
  const store = await emprendedorStore(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/reportes')

  // 7 días: 3 pedidos de hoy, $12.000 + $3.000 + $3.600.
  await expect(period(page, '7 días')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-range]')).toHaveText(/^Del \d+( de \S+)? al \d+ de \S+ de \d{4}$/)
  await expect(kpis(page)).toContainText('$18.600')
  await expect(kpis(page)).toContainText(/Pedidos\s*3/)
  await expect(kpis(page)).toContainText('$6.200')
  await expect(kpis(page)).toContainText(/Producto más vendido\s*Hallulla\s*3 unidades/)
  await expect(kpis(page)).toContainText('Sin ventas en el período anterior')
  await expect(chartTable(page).locator('tbody tr')).toHaveCount(7)
  await expect(chartTable(page).locator('tfoot')).toContainText('$18.600')
  await expect(topProducts(page).locator('[data-top-product]')).toHaveCount(3)
  await expect(topProducts(page).locator('[data-top-product]').first()).toContainText('Hallulla')

  // Canales: lo mismo que la API (porcentajes enteros que suman 100).
  const api = await page.request.get('/api/v1/reports/sales?period=7d', { headers: store.headers })
  const report = (await api.json()) as { channels: { channel: string; percent: number; orders: number }[] }
  for (const channel of report.channels) {
    const row = channels(page).locator(`[data-channel="${channel.channel}"]`)
    await expect(row).toContainText(`${channel.percent} %`)
    await expect(row).toContainText(`${channel.orders} pedido`)
  }
  await expect(channels(page).locator('[data-channel="tienda_fisica"]')).toContainText('65 %')

  // Compartir: el período y las cifras, sin clientes.
  const share = actions(page).getByRole('link', { name: 'Compartir resumen' })
  const href = decodeURIComponent((await share.getAttribute('href')) ?? '')
  expect(href).toMatch(/^https:\/\/wa\.me\/\?text=Resumen de ventas de Tienda E2E reportes, del /)
  expect(href).toContain('$18.600 en 3 pedidos')
  expect(href).not.toMatch(/Ana|Luis|Carla/)

  // CSV con el nombre del servidor.
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    actions(page).getByRole('button', { name: 'Descargar Excel (CSV)' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^ventas-e2e-reportes-\d{4}-\d{2}-\d{2}-al-\d{4}-\d{2}-\d{2}\.csv$/)
  const csv = await readFile((await download.path()) ?? '', 'utf8')
  expect(csv.trim().split(/\r?\n/)).toHaveLength(4)
  expect(csv).toContain('Vitrina web')
  await expect(page.locator('[data-report-notice]')).toHaveText(`Descargaste ${download.suggestedFilename()}.`)

  // Períodos en la URL; recargar mantiene el período.
  await period(page, '30 días').click()
  await expect(page).toHaveURL('/reportes?periodo=30d')
  await expect(chartTable(page).locator('tbody tr')).toHaveCount(30)
  await page.reload()
  await expect(period(page, '30 días')).toHaveAttribute('aria-pressed', 'true')
  await expect(kpis(page)).toContainText('$18.600')

  await period(page, 'Mes anterior').click()
  await expect(page).toHaveURL('/reportes?periodo=mes-anterior')
  await expect(kpis(page)).toContainText('Sin ventas')
  await expect(page.getByText('Todavía no tienes ventas en este período.').first()).toBeVisible()
  await expect(topProducts(page)).toContainText('Todavía no vendes productos en este período.')

  // Personalizado: el error en su campo y un rango largo agrupado por mes.
  await period(page, 'Personalizado').click()
  const form = page.getByRole('form', { name: 'Período personalizado' })
  await form.getByLabel('Desde').fill(chileDate(0))
  await form.getByLabel('Hasta').fill(chileDate(5))
  await form.getByRole('button', { name: 'Aplicar' }).click()
  await expect(form).toContainText('La fecha de término debe ser igual o posterior a la de inicio.')
  await expect(page).toHaveURL('/reportes?periodo=mes-anterior')

  await form.getByLabel('Desde').fill(chileDate(200))
  await form.getByLabel('Hasta').fill(chileDate(0))
  await form.getByRole('button', { name: 'Aplicar' }).click()
  await expect(page).toHaveURL(`/reportes?periodo=personalizado&desde=${chileDate(200)}&hasta=${chileDate(0)}`)
  await expect(page.getByText('Por mes')).toBeVisible()
  await expect(chartTable(page).locator('thead')).toContainText('Mes')
  await expect(kpis(page)).toContainText('$18.600')

  await form.getByLabel('Desde').fill(chileDate(60))
  await form.getByRole('button', { name: 'Aplicar' }).click()
  await expect(page.getByText('Por semana')).toBeVisible()
})

test('plan gratuito: candados y el aviso del plan (criterio 3)', async ({ page }) => {
  await freeStore(page)
  await page.goto('/reportes')

  await expect(kpis(page)).toContainText('$6.000')
  await expect(kpis(page)).toContainText('Comparación en el Plan Emprendedor')
  await expect(period(page, '30 días, disponible en el Plan Emprendedor')).toBeVisible()
  await expect(channels(page)).toContainText('Disponible en el Plan Emprendedor')
  await expect(page.locator('[data-donut]')).toHaveCount(0)

  const dialog = page.getByRole('dialog', { name: 'El Plan Emprendedor llega muy pronto' })
  await period(page, 'Mes anterior, disponible en el Plan Emprendedor').click()
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('[data-plan-price]')).toHaveText('$9.990 al mes')
  await expect(page).toHaveURL('/reportes')
  await dialog.getByRole('button', { name: 'Entendido' }).click()

  await channels(page).getByRole('button', { name: 'Conocer el plan' }).click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Entendido' }).click()

  await actions(page).getByRole('button', { name: 'Descargar Excel (CSV), disponible en el Plan Emprendedor' }).click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Entendido' }).click()
  await expect(actions(page).getByRole('link', { name: 'Compartir resumen' })).toHaveAttribute('href', /^https:\/\/wa\.me\//)
})

test.describe('URL de un período avanzado en el plan gratuito', () => {
  test.use(allowHttpErrors(NO_SESSION, FORBIDDEN_PERIOD))

  test('vuelve a 7 días con un aviso (criterio 3)', async ({ page }) => {
    await freeStore(page)
    await page.goto('/reportes?periodo=30d')
    await expect(page.locator('[data-report-notice]')).toHaveText(
      '30 días es parte del Plan Emprendedor: te mostramos los últimos 7 días.',
    )
    await expect(page).toHaveURL('/reportes')
    await expect(period(page, '7 días')).toHaveAttribute('aria-pressed', 'true')
    await expect(kpis(page)).toContainText('$6.000')
  })
})

test('imprimir deja solo el reporte (criterio 4)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await demoLogin(page)
  await page.goto('/reportes')
  await expect(chartTable(page).locator('tbody tr')).toHaveCount(7)
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByText(`Reporte de ventas · Del`)).toBeVisible()
  // getByRole no ve lo oculto: se buscan por CSS para comprobar que la impresión los esconde.
  for (const hidden of ['aside', 'header.sticky', '[aria-label="Período del reporte"]', '[aria-label="Exportar y compartir"]']) {
    await expect(page.locator(hidden).first()).toBeAttached()
    for (const element of await page.locator(hidden).all()) await expect(element).toBeHidden()
  }
  await expect(kpis(page)).toBeVisible()
  await waitForFonts(page)
  await page.screenshot({ path: `${CAPTURES}/reportes-impresion-1440.png`, fullPage: true })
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
    await page.goto('/reportes')
    await expect(chartTable(page).locator('tbody tr')).toHaveCount(7)
    await expect(page.locator('[data-donut]')).toBeVisible()
    await shot('reportes')

    await period(page, 'Personalizado').click()
    const form = page.getByRole('form', { name: 'Período personalizado' })
    await form.getByLabel('Desde').fill(chileDate(0))
    await form.getByLabel('Hasta').fill(chileDate(3))
    await form.getByRole('button', { name: 'Aplicar' }).click()
    await expect(form).toContainText('La fecha de término debe ser igual o posterior a la de inicio.')
    await shot('reportes-rango-invalido')

    await page.context().clearCookies()
    await page.evaluate(() => localStorage.clear())
    await freeStore(page)
    await page.goto('/reportes')
    await expect(kpis(page)).toContainText('Comparación en el Plan Emprendedor')
    await shot('reportes-gratuito')
    await period(page, '30 días, disponible en el Plan Emprendedor').click()
    await expect(page.getByRole('dialog', { name: 'El Plan Emprendedor llega muy pronto' })).toBeVisible()
    await shot('reportes-plan')
  })
}
