import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import type { APIRequestContext, Page } from '@playwright/test'
import { allowHttpErrors, expect, test } from './fixtures'
import { expectAccessibleLayout, NO_SESSION, waitForFonts } from './helpers'

/** Spec 3B-2 contra la API real: vitrina pública `/t/:slug`, pedido del cliente y "Tu vitrina" en el Inicio. */

const CAPTURES = resolve(import.meta.dirname, '../../docs/capturas/3B-2')
const PASSWORD = 'Hallullas del barrio 2026'

test.use(allowHttpErrors(NO_SESSION))

interface Store {
  slug: string
  name: string
  headers: Record<string, string>
  products: Record<string, string>
}

const PRODUCTS = [
  { name: 'Marraqueta', priceClp: 1500, stock: 45, category: 'Panes' },
  { name: 'Hallulla', priceClp: 1200, stock: 38, category: 'Panes' },
  { name: 'Torta de chocolate', priceClp: 12000, stock: 3, category: 'Tortas' },
  { name: 'Sopaipillas', priceClp: 350, stock: 0, category: 'Panes' },
]

/** Cuenta nueva con su tienda publicada (onboarding completo), categorías y productos. */
async function newStore(page: Page, { complete = true } = {}): Promise<Store> {
  const id = randomUUID().slice(0, 8)
  const request = page.request
  const register = await request.post('/api/v1/auth/register', {
    data: { name: 'Rosa Pérez', email: `e2e-vitrina-${id}@pyme.example`, password: PASSWORD, acceptPrivacy: true },
  })
  expect(register.status()).toBe(201)
  const headers = { authorization: `Bearer ${(await register.json()).accessToken as string}` }
  const name = `Panadería ${id}`
  const created = await request.post('/api/v1/stores', {
    headers,
    data: { name, category: 'panaderia', whatsapp: '9 1234 5678' },
  })
  expect(created.status()).toBe(201)
  const slug = (await created.json()).store.slug as string

  const categories: Record<string, number> = {}
  for (const category of ['Panes', 'Tortas']) {
    const res = await request.post('/api/v1/categories', { headers, data: { name: category } })
    expect(res.status()).toBe(201)
    categories[category] = (await res.json()).category.id as number
  }
  const products: Record<string, string> = {}
  for (const { category, ...product } of PRODUCTS) {
    const res = await request.post('/api/v1/products', {
      headers,
      data: { published: true, categoryId: categories[category], ...product },
    })
    expect(res.status()).toBe(201)
    products[product.name] = (await res.json()).product.id as string
  }
  if (complete) {
    const steps: [number, object][] = [
      [2, { primaryColor: '#9A3412' }],
      [3, {}],
      [4, { paymentMethods: ['efectivo', 'transferencia'] }],
    ]
    for (const [step, body] of steps) {
      const res = await request.patch(`/api/v1/stores/me/onboarding/${step}`, { headers, data: { complete: true, ...body } })
      expect(res.ok(), `paso ${step} del onboarding`).toBe(true)
    }
  }
  return { slug, name, headers, products }
}

async function setStock(request: APIRequestContext, store: Store, name: string, stock: number): Promise<void> {
  const res = await request.post(`/api/v1/inventory/${store.products[name]}/adjust`, {
    headers: store.headers,
    data: { stock, reason: 'Conteo' },
  })
  expect(res.ok()).toBe(true)
}

async function unpublish(request: APIRequestContext, store: Store, name: string): Promise<void> {
  const res = await request.patch(`/api/v1/products/${store.products[name]}`, { headers: store.headers, data: { published: false } })
  expect(res.ok()).toBe(true)
}

const productList = (page: Page) => page.getByRole('list', { name: 'Productos de la tienda' })
const card = (page: Page, name: string) => productList(page).getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) })
const cartBar = (page: Page) => page.getByRole('button', { name: /^Ver pedido/ })
const checkout = (page: Page) => page.getByRole('dialog', { name: 'Tu pedido' })

async function add(page: Page, name: string, times = 1): Promise<void> {
  await page.getByRole('button', { name: `Agregar ${name}`, exact: true }).click()
  for (let i = 1; i < times; i += 1) await page.getByRole('button', { name: `Agregar una unidad de ${name}` }).first().click()
}

async function fillCustomer(page: Page, name: string, phone: string): Promise<void> {
  await checkout(page).getByLabel('Nombre').fill(name)
  await checkout(page).getByLabel('Celular').fill(phone)
}

test.describe('cliente en el celular (390 px)', () => {
  test.beforeEach(async ({ page }) => page.setViewportSize({ width: 390, height: 844 }))

  test('cabecera, filtros, agotado y carrito con cantidades (criterios 1 y 2)', async ({ page }) => {
    const store = await newStore(page)
    await page.goto(`/t/${store.slug}`)

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(store.name)
    await expect(page).toHaveTitle(new RegExp(store.name))
    await expect(productList(page).getByRole('listitem')).toHaveCount(4)
    await expect(card(page, 'Sopaipillas')).toContainText('Agotado')
    await expect(page.getByRole('button', { name: 'Agotado: Sopaipillas' })).toBeDisabled()

    const filters = page.getByRole('group', { name: 'Filtrar por categoría' })
    await filters.getByRole('button', { name: 'Tortas' }).click()
    await expect(filters.getByRole('button', { name: 'Tortas' })).toHaveAttribute('aria-pressed', 'true')
    await expect(productList(page).getByRole('listitem')).toHaveCount(1)
    await filters.getByRole('button', { name: 'Todos' }).click()
    await expect(productList(page).getByRole('listitem')).toHaveCount(4)

    await expect(cartBar(page)).toBeHidden()
    await add(page, 'Hallulla', 2)
    await add(page, 'Marraqueta')
    await expect(cartBar(page)).toHaveText('Ver pedido (3) · $3.900')
    await waitForFonts(page)
    await expectAccessibleLayout(page)
    await page.screenshot({ path: resolve(CAPTURES, 'vitrina-390.png'), fullPage: true })

    await cartBar(page).click()
    const dialog = checkout(page)
    await expect(dialog.locator('[data-cart-total]')).toHaveText('$3.900')
    await dialog.getByRole('button', { name: 'Agregar una unidad de Marraqueta' }).click()
    await expect(dialog.locator('[data-cart-total]')).toHaveText('$5.400')
    await dialog.locator('[data-cart-line]').filter({ hasText: 'Hallulla' }).getByRole('button', { name: 'Quitar Hallulla del pedido' }).last().click()
    await expect(dialog.locator('[data-cart-line]')).toHaveCount(1)
    await expect(dialog.locator('[data-cart-total]')).toHaveText('$3.000')
    await expectAccessibleLayout(page)
    await page.screenshot({ path: resolve(CAPTURES, 'pedido-390.png') })
  })

  test('el pedido sobrevive a la recarga y lo que se agotó u ocultó se quita con aviso (criterio 3)', async ({ page }) => {
    const store = await newStore(page)
    await page.goto(`/t/${store.slug}`)
    await add(page, 'Hallulla', 2)
    await add(page, 'Marraqueta')
    await add(page, 'Torta de chocolate')
    await expect(cartBar(page)).toHaveText('Ver pedido (4) · $15.900')

    await page.reload()
    await expect(cartBar(page)).toHaveText('Ver pedido (4) · $15.900')

    await setStock(page.request, store, 'Torta de chocolate', 0)
    await unpublish(page.request, store, 'Marraqueta')
    await page.reload()
    await expect(page.getByRole('status').filter({ hasText: 'Quitamos' })).toHaveText(
      'Quitamos Torta de chocolate y un producto de tu pedido: ya no están disponibles.',
    )
    await expect(cartBar(page)).toHaveText('Ver pedido (2) · $2.400')
  })

  test.describe('sin stock al enviar', () => {
    test.use(allowHttpErrors(NO_SESSION, { status: 409, url: /\/api\/v1\/storefront\/[^/]+\/orders$/ }))

    test('sin datos no envía; un 409 de stock aparece en su línea (criterio 4)', async ({ page }) => {
      const store = await newStore(page)
      await page.goto(`/t/${store.slug}`)
      await add(page, 'Torta de chocolate', 3)
      await cartBar(page).click()
      const dialog = checkout(page)

      await dialog.getByRole('button', { name: 'Enviar pedido' }).click()
      await expect(dialog.getByLabel('Nombre')).toHaveAttribute('aria-invalid', 'true')
      await expect(dialog).toContainText('Ingresa tu nombre.')
      await expect(dialog.getByLabel('Nombre')).toBeFocused()
      await fillCustomer(page, 'Camila Rojas', '123')
      await dialog.getByRole('button', { name: 'Enviar pedido' }).click()
      await expect(dialog.getByLabel('Celular')).toHaveAttribute('aria-invalid', 'true')

      await setStock(page.request, store, 'Torta de chocolate', 1)
      await dialog.getByLabel('Celular').fill('9 5555 1234')
      await dialog.getByRole('button', { name: 'Enviar pedido' }).click()
      await expect(dialog.locator('[data-cart-line]').filter({ hasText: 'Torta de chocolate' })).toContainText(
        'Solo queda 1 unidad de Torta de chocolate',
      )
      await expect(dialog.getByRole('alert')).toBeVisible()
      await expectAccessibleLayout(page)
      await page.screenshot({ path: resolve(CAPTURES, 'sin-stock-390.png') })
    })
  })

  test('pedido válido: confirmación, aviso por WhatsApp y aparece en Pedidos como Nuevo (criterio 5)', async ({ page }) => {
    const store = await newStore(page)
    await page.goto(`/t/${store.slug}`)
    await add(page, 'Hallulla', 2)
    await add(page, 'Marraqueta')
    await cartBar(page).click()
    await fillCustomer(page, 'Camila Rojas', '9 5555 1234')
    await checkout(page).getByRole('button', { name: 'Enviar pedido' }).click()

    const done = page.getByRole('dialog', { name: '¡Pedido enviado!' })
    await expect(done.locator('[data-order-code]')).toHaveText(/0001/)
    await expect(done).toContainText('La tienda te contactará al 9 5555 1234')
    await expect(done).toContainText('$3.900')
    const notice = done.getByRole('link', { name: /Avisar a la tienda por WhatsApp/ })
    await expect(notice).toHaveAttribute('href', /^https:\/\/wa\.me\/56912345678\?text=.*Camila%20Rojas/)
    await expectAccessibleLayout(page)
    await page.screenshot({ path: resolve(CAPTURES, 'confirmacion-390.png') })

    await done.getByRole('button', { name: 'Seguir viendo productos' }).click()
    await expect(cartBar(page)).toBeHidden()
    await page.reload()
    await expect(productList(page)).toBeVisible()
    await expect(cartBar(page)).toBeHidden()

    // El emprendedor lo ve en Pedidos como Nuevo, con canal "Vitrina web".
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/pedidos')
    const row = page.getByRole('row', { name: /Camila Rojas/ }).first()
    await expect(row).toContainText('Nuevo')
    await expect(row).toContainText('2 Hallulla + 1 Marraqueta')
    await row.getByRole('button', { name: 'Detalle' }).click()
    await expect(page.getByRole('dialog')).toContainText('Vitrina web')
  })
})

test.describe('tienda no encontrada (criterio 6)', () => {
  test.use(allowHttpErrors(NO_SESSION, { status: 404, url: /\/api\/v1\/storefront\/[^/]+$/ }))

  test('slug inexistente y onboarding a medias muestran "Tienda no encontrada"', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/t/no-existe-esta-tienda')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tienda no encontrada')
    await expect(page.getByRole('link', { name: 'Conocer DigitalizaTuPyme' })).toBeVisible()
    await expectAccessibleLayout(page)
    await page.screenshot({ path: resolve(CAPTURES, 'no-encontrada-390.png') })

    const unfinished = await newStore(page, { complete: false })
    await page.goto(`/t/${unfinished.slug}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tienda no encontrada')
  })
})

for (const width of [1920, 1440]) {
  test(`vitrina y pedido sin violaciones de axe a ${width} px (criterio 8)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 })
    const store = await newStore(page)
    await page.goto(`/t/${store.slug}`)
    await add(page, 'Hallulla')
    await waitForFonts(page)
    await expectAccessibleLayout(page)
    await page.screenshot({ path: resolve(CAPTURES, `vitrina-${width}.png`), fullPage: true })
    await cartBar(page).click()
    await expect(checkout(page)).toBeVisible()
    await expectAccessibleLayout(page)
  })
}

test('"Tu vitrina" en el Inicio: copiar el enlace y ver la vitrina (criterio 7)', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.setViewportSize({ width: 1440, height: 900 })
  const store = await newStore(page)
  await page.goto('/dashboard')

  const share = page.getByRole('region', { name: 'Tu vitrina' })
  const url = new URL(`/t/${store.slug}`, page.url()).toString()
  await expect(share.getByLabel('Enlace de tu vitrina')).toHaveValue(url)
  await share.getByRole('button', { name: 'Copiar enlace' }).click()
  await expect(share.getByRole('status')).toHaveText('Enlace copiado')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url)
  await page.screenshot({ path: resolve(CAPTURES, 'inicio-tu-vitrina-1440.png'), fullPage: true })

  const [popup] = await Promise.all([page.waitForEvent('popup'), share.getByRole('link', { name: /Ver mi vitrina/ }).click()])
  await expect(popup.getByRole('heading', { level: 1 })).toHaveText(store.name)
})
