import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { allowHttpErrors, expect, test } from './fixtures'
import { expectAccessibleLayout, NO_SESSION, waitForFonts } from './helpers'

/** Spec 2B-2 contra la API real: pantalla P5, diálogo del producto, campana, alertas y exportación. */

const CAPTURES = resolve(import.meta.dirname, '../../docs/capturas/2B-2')
const PASSWORD = 'Hallullas del barrio 2026'

test.use(allowHttpErrors(NO_SESSION))

interface SeedProduct {
  name: string
  stock: number
  minimumStock?: number
  sku?: string
  published?: boolean
}

/** Cuenta nueva con su tienda y productos, creada desde el contexto del navegador (la app recupera la sesión). */
async function newStore(page: Page, products: SeedProduct[] = []): Promise<void> {
  const id = randomUUID().slice(0, 8)
  const register = await page.request.post('/api/v1/auth/register', {
    data: { name: 'Rosa Pérez', email: `e2e-inventario-${id}@pyme.example`, password: PASSWORD, acceptPrivacy: true },
  })
  expect(register.status()).toBe(201)
  const headers = { authorization: `Bearer ${(await register.json()).accessToken as string}` }
  const store = await page.request.post('/api/v1/stores', {
    headers,
    data: { name: `Panadería ${id}`, category: 'panaderia', whatsapp: '9 1234 5678' },
  })
  expect(store.status()).toBe(201)
  for (const product of products) {
    const res = await page.request.post('/api/v1/products', { headers, data: { priceClp: 1000, published: true, ...product } })
    expect(res.status()).toBe(201)
  }
}

/** Los seis productos del mockup P5. */
const BAKERY: SeedProduct[] = [
  { name: 'Marraqueta', stock: 45, minimumStock: 20, sku: 'PAN-001' },
  { name: 'Hallulla', stock: 38, minimumStock: 15, sku: 'PAN-002' },
  { name: 'Pan amasado', stock: 22, minimumStock: 10 },
  { name: 'Torta de chocolate', stock: 3, minimumStock: 5, sku: 'PAS-001' },
  { name: 'Empanada de pino', stock: 18, minimumStock: 10, published: false },
  { name: 'Sopaipillas', stock: 0, minimumStock: 20 },
]

const table = (page: Page) => page.getByRole('table', { name: /Stock de tus productos/ })
const rowNames = (page: Page) => table(page).getByRole('rowheader').locator('span.text-label-lg').allTextContents()
const bell = (page: Page) => page.getByRole('button', { name: /^Alertas de stock/ })

test('pantalla con aviso, contadores y lo urgente primero; filtro y búsqueda en la URL (criterio 1)', async ({ page }) => {
  await newStore(page, BAKERY)
  await page.goto('/inventario')

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inventario')
  await expect(page.getByRole('region', { name: 'Aviso de stock' })).toContainText(
    '1 producto agotado y 1 con stock bajo. Revisa y repón antes de que se agoten.',
  )
  const summary = page.getByRole('region', { name: 'Resumen del inventario' })
  await expect(summary.getByRole('link', { name: /Productos en stock 5/ })).toBeVisible()
  await expect(summary.getByRole('link', { name: /Stock bajo 1/ })).toBeVisible()
  await expect(summary.getByRole('link', { name: /Agotados 1/ })).toBeVisible()
  for (const label of ['Todos (6)', 'Normal (4)', 'Stock bajo (1)', 'Agotado (1)']) {
    await expect(page.getByRole('button', { name: label })).toBeVisible()
  }
  await expect.poll(() => rowNames(page)).toEqual([
    'Sopaipillas',
    'Torta de chocolate',
    'Empanada de pino',
    'Hallulla',
    'Marraqueta',
    'Pan amasado',
  ])
  await expect(table(page).getByRole('row', { name: /Empanada de pino/ })).toContainText('Oculto')
  await expect(page.getByRole('button', { name: 'Reponer urgente Sopaipillas' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reponer Torta de chocolate' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reponer Marraqueta' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Normal (4)' }).click()
  await expect(page).toHaveURL('/inventario?estado=disponible')
  await expect.poll(() => rowNames(page)).toEqual(['Empanada de pino', 'Hallulla', 'Marraqueta', 'Pan amasado'])

  await page.getByLabel('Buscar producto').fill('HALLU')
  await expect(page).toHaveURL('/inventario?buscar=HALLU&estado=disponible')
  await expect.poll(() => rowNames(page)).toEqual(['Hallulla'])

  await page.reload()
  await expect.poll(() => rowNames(page)).toEqual(['Hallulla'])
  await expect(page.getByLabel('Buscar producto')).toHaveValue('HALLU')
  await page.goBack()
  await expect(page).toHaveURL('/inventario')

  await page.getByRole('region', { name: 'Aviso de stock' }).getByRole('button', { name: 'Ver productos' }).click()
  await expect(page).toHaveURL('/inventario?estado=stock_bajo')
  await expect.poll(() => rowNames(page)).toEqual(['Torta de chocolate'])
})

test('reponer, corregir, historial y mínimo desde el diálogo del producto (criterio 3)', async ({ page }) => {
  await newStore(page, BAKERY)
  await page.goto('/inventario')

  // "Reponer" abre la pestaña Reponer; se valida en el cliente.
  await page.getByRole('button', { name: 'Reponer Torta de chocolate' }).click()
  const dialog = page.getByRole('dialog', { name: 'Torta de chocolate' })
  await expect(dialog.getByRole('tab', { name: 'Reponer' })).toHaveAttribute('aria-selected', 'true')
  await dialog.getByRole('button', { name: 'Reponer', exact: true }).click()
  await expect(dialog.getByLabel('Unidades que llegaron')).toHaveAccessibleDescription(/Ingresa cuántas unidades llegaron/)
  await dialog.getByLabel('Unidades que llegaron').fill('12')
  await expect(dialog.getByText('Quedarás con 15 unidades.')).toBeVisible()
  await dialog.getByLabel('Motivo (opcional)').fill('Horneada de la tarde')
  await dialog.getByRole('button', { name: 'Reponer', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Stock de Torta de chocolate actualizado: 15 unidades.').first()).toBeVisible()
  const torta = table(page).getByRole('row', { name: /Torta de chocolate/ })
  await expect(torta).toContainText('15')
  await expect(torta).toContainText('Normal')
  await expect(page.getByRole('button', { name: 'Stock bajo (0)' })).toBeVisible()
  await expect(bell(page)).toHaveAccessibleName('Alertas de stock: 1')

  // Corregir: motivo obligatorio, motivos frecuentes y diferencia.
  await page.getByRole('button', { name: 'Actualizar stock de Torta de chocolate' }).click()
  await expect(dialog.getByRole('tab', { name: 'Corregir stock' })).toHaveAttribute('aria-selected', 'true')
  await dialog.getByLabel('Unidades que tienes realmente').fill('11')
  await expect(dialog.getByText('Diferencia: −4 unidades.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Guardar corrección' }).click()
  await expect(dialog.getByRole('textbox', { name: 'Motivo' })).toHaveAttribute('aria-invalid', 'true')
  await dialog.getByRole('button', { name: 'Merma' }).click()
  await dialog.getByRole('button', { name: 'Guardar corrección' }).click()
  await expect(dialog).toBeHidden()
  await expect(torta).toContainText('11')

  // Historial: lo más nuevo arriba, con signo.
  await page.getByRole('button', { name: 'Actualizar stock de Torta de chocolate' }).click()
  await dialog.getByRole('tab', { name: 'Corregir stock' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(dialog.getByRole('tab', { name: 'Historial' })).toBeFocused()
  const history = dialog.getByRole('list', { name: 'Movimientos del producto' })
  await expect(history.getByRole('listitem')).toHaveCount(3)
  await expect(history.getByRole('listitem').nth(0)).toContainText('Corrección')
  await expect(history.getByRole('listitem').nth(0)).toContainText('Merma')
  await expect(history.getByRole('listitem').nth(0)).toContainText('−4')
  await expect(history.getByRole('listitem').nth(1)).toContainText('Horneada de la tarde')
  await expect(history.getByRole('listitem').nth(1)).toContainText('+12')
  await expect(history.getByRole('listitem').nth(2)).toContainText('Stock inicial')

  // Mínimo: se guarda sin cerrar y recalcula el estado.
  await dialog.getByLabel('Stock mínimo').fill('11')
  await dialog.getByRole('button', { name: 'Guardar mínimo' }).click()
  await expect(dialog.getByText('Mínimo guardado: 11.')).toBeVisible()
  await expect(dialog.getByText('Stock bajo', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'Actualizar stock de Torta de chocolate' })).toBeFocused()
  await expect(torta).toContainText('Stock bajo')
})

test('la campana muestra el total en todas las pantallas y su panel lleva al filtro (criterio 4)', async ({ page }) => {
  await newStore(page, BAKERY)
  await page.goto('/productos')
  await expect(bell(page)).toHaveAccessibleName('Alertas de stock: 2')

  await bell(page).click()
  const panel = page.getByRole('region', { name: 'Alertas de stock' })
  await expect(panel.getByRole('link')).toHaveText(['1 agotado', '1 con stock bajo'])
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(bell(page)).toBeFocused()

  await page.keyboard.press('Enter')
  await panel.getByRole('link', { name: '1 agotado' }).click()
  await expect(page).toHaveURL('/inventario?estado=agotado')
  await expect(panel).toBeHidden()
  await expect.poll(() => rowNames(page)).toEqual(['Sopaipillas'])
})

test('"Configurar alertas" guarda el mínimo de una fila (criterio 5)', async ({ page }) => {
  await newStore(page, BAKERY)
  await page.goto('/inventario')
  await page.getByRole('button', { name: 'Configurar alertas' }).click()
  const dialog = page.getByRole('dialog', { name: 'Configurar alertas' })
  await dialog.getByRole('textbox', { name: 'Mínimo de Marraqueta' }).fill('50')
  await dialog.getByRole('button', { name: 'Guardar mínimo de Marraqueta' }).click()
  await expect(dialog.getByText('Guardado')).toBeVisible()
  await dialog.getByRole('textbox', { name: 'Mínimo de Hallulla' }).fill('1,5')
  await dialog.getByRole('button', { name: 'Guardar mínimo de Hallulla' }).click()
  await expect(dialog.getByText('Ingresa el mínimo como número entero, sin decimales.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Listo' }).click()

  await expect(table(page).getByRole('row', { name: /Marraqueta/ })).toContainText('Stock bajo')
  await expect(page.getByRole('button', { name: 'Stock bajo (2)' })).toBeVisible()
  await expect(bell(page)).toHaveAccessibleName('Alertas de stock: 3')
})

test('"Exportar inventario" descarga el CSV del filtro actual (criterio 6)', async ({ page }) => {
  await newStore(page, BAKERY)
  await page.goto('/inventario?estado=stock_bajo')
  await expect.poll(() => rowNames(page)).toEqual(['Torta de chocolate'])

  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exportar inventario' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toMatch(/^inventario-\d{4}-\d{2}-\d{2}\.csv$/)
  const path = await download.path()
  const content = await readFile(path, 'utf8')
  expect(content.split('\r\n')).toEqual([
    '﻿Producto;SKU;Stock actual;Stock mínimo;Estado;Visible en la vitrina',
    'Torta de chocolate;PAS-001;3;5;Stock bajo;Sí',
    '',
  ])
  await expect(page.getByText(/Descargaste inventario-/).first()).toBeVisible()
})

test('estado vacío sin productos y vacío con filtro (criterio 2)', async ({ page }) => {
  await newStore(page)
  await page.goto('/inventario')
  await expect(page.getByRole('heading', { name: 'Todavía no tienes productos' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Aviso de stock' })).toHaveCount(0)
  await expect(bell(page)).toHaveAccessibleName('Alertas de stock: 0')

  await page.goto('/inventario?buscar=nada')
  await expect(page.getByRole('heading', { name: 'Todavía no tienes productos' })).toBeVisible()
})

test.describe('error de la API (criterio 2)', () => {
  test.use(allowHttpErrors(NO_SESSION, { status: 500, url: /\/api\/v1\/inventory\?/ }))

  test('muestra el error y "Reintentar" vuelve a cargar', async ({ page }) => {
    await newStore(page, BAKERY.slice(0, 2))
    let fail = true
    await page.route(/\/api\/v1\/inventory\?/, async (route) => {
      if (fail) await route.fulfill({ status: 500, contentType: 'application/problem+json', body: JSON.stringify({ status: 500, detail: 'x' }) })
      else await route.fallback()
    })
    await page.goto('/inventario?estado=disponible')
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible()
    fail = false
    await page.getByRole('button', { name: 'Reintentar' }).click()
    await expect.poll(() => rowNames(page)).toEqual(['Hallulla', 'Marraqueta'])
  })

  test('con filtro sin resultados ofrece "Ver todos"', async ({ page }) => {
    await newStore(page, BAKERY.slice(0, 2))
    await page.goto('/inventario?estado=agotado')
    await expect(page.getByRole('heading', { name: 'No hay productos con este filtro' })).toBeVisible()
    await page.getByRole('button', { name: 'Ver todos' }).click()
    await expect(page).toHaveURL('/inventario')
    await expect.poll(() => rowNames(page)).toEqual(['Hallulla', 'Marraqueta'])
  })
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
    await newStore(page, BAKERY)
    await page.goto('/inventario')
    const list = viewport.name === '390' ? page.getByRole('list', { name: 'Stock de tus productos' }) : table(page)
    await expect(list.getByText('Sopaipillas')).toBeVisible()
    await shot('inventario')

    await page.getByRole('button', { name: 'Reponer Torta de chocolate' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await shot('reponer')
    await page.getByRole('dialog').getByRole('tab', { name: 'Historial' }).click()
    await expect(page.getByRole('list', { name: 'Movimientos del producto' })).toBeVisible()
    await shot('historial')
    await page.keyboard.press('Escape')

    await bell(page).click()
    await expect(page.getByRole('region', { name: 'Alertas de stock' })).toBeVisible()
    await shot('campana')
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Configurar alertas' }).click()
    await expect(page.getByRole('dialog', { name: 'Configurar alertas' })).toBeVisible()
    await shot('configurar-alertas')
  })
}
