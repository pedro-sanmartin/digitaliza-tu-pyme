import { randomUUID } from 'node:crypto'
import type { Locator, Page } from '@playwright/test'
import { SUPPORT_ACCOUNT } from './api-server'
import { allowHttpErrors, expect, test } from './fixtures'
import { expectAccessibleLayout, login, NO_SESSION, NO_STORE, waitForFonts } from './helpers'

/**
 * Spec 5A-1 (criterio 3): todas las pantallas y los diálogos principales pasan axe a 390 px sin scroll
 * horizontal, y el flujo principal se completa solo con el teclado.
 */

const PASSWORD = 'Pan amasado de la esquina 2026'
const DEMO_SLUG = 'panaderia-dona-rosa'

test.use(allowHttpErrors(NO_SESSION, NO_STORE))

/** Espera a que la pantalla termine de cargar (título visible, sin "Cargando…" ni peticiones pendientes). */
async function settle(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await waitForFonts(page)
}

async function check(page: Page, path: string): Promise<void> {
  await page.goto(path)
  await settle(page)
  await test.step(`axe ${path}`, () => expectAccessibleLayout(page))
}

async function checkDialog(page: Page, dialog: Locator): Promise<void> {
  await expect(dialog).toBeVisible()
  await page.waitForLoadState('networkidle')
  await expectAccessibleLayout(page)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
}

/**
 * Tienda propia con datos (categoría, productos con uno bajo el mínimo, pedidos y un ticket), creada por la API
 * desde el navegador: la sesión queda abierta. No usa la cuenta demo, que comparten otras pruebas en paralelo
 * y tiene un máximo de 5 sesiones activas.
 */
async function newStoreWithData(page: Page): Promise<void> {
  const id = randomUUID().slice(0, 8)
  const register = await page.request.post('/api/v1/auth/register', {
    data: { name: 'Rosa Pérez', email: `e2e-qa-tienda-${id}@pyme.example`, password: PASSWORD, acceptPrivacy: true },
  })
  expect(register.status()).toBe(201)
  const headers = { authorization: `Bearer ${(await register.json()).accessToken as string}` }
  const post = async (path: string, data: unknown) => {
    const res = await page.request.post(`/api/v1${path}`, { headers, data })
    expect(res.status(), path).toBe(201)
    return res.json()
  }
  await post('/stores', { name: `Panadería ${id}`, category: 'panaderia', whatsapp: '9 1234 5678', complete: true })
  const { category } = await post('/categories', { name: 'Panes' })
  const products: string[] = []
  for (const [name, priceClp, stock] of [['Marraqueta', 1500, 45], ['Hallulla', 1200, 3], ['Torta de chocolate', 12000, 0]] as const) {
    const { product } = await post('/products', { name, priceClp, stock, minimumStock: 5, published: true, categoryId: category.id })
    products.push(product.id as string)
  }
  for (const customerName of ['Juan Pérez', 'Carmen Silva']) {
    await post('/orders', {
      customerName,
      customerPhone: '',
      customerEmail: '',
      channel: 'whatsapp',
      items: [{ productId: products[0], quantity: 2 }],
    })
  }
  await post('/support/tickets', { subject: 'Fotos desde el celular', category: 'catalogo', description: 'No encuentro el botón para subir fotos.' })
}

test.describe('móvil (390 px): axe en todas las pantallas', () => {
  test.beforeEach(async ({ page }) => page.setViewportSize({ width: 390, height: 844 }))

  test('pantallas públicas', async ({ page }) => {
    for (const path of ['/', '/login', '/terminos', '/privacidad', `/t/${DEMO_SLUG}`, '/no-existe-esta-pagina']) {
      await check(page, path)
    }
  })

  test('pantallas de la tienda', async ({ page }) => {
    // Ocho análisis de axe seguidos: con toda la suite en paralelo pasa de los 30 s por defecto.
    test.slow()
    await newStoreWithData(page)
    for (const path of ['/dashboard', '/productos', '/productos/nuevo', '/inventario', '/pedidos', '/pedidos/nuevo', '/reportes', '/cuenta']) {
      await check(page, path)
    }
  })

  test('diálogos principales y edición de un producto', async ({ page }) => {
    test.slow()
    await newStoreWithData(page)
    await page.goto('/productos')
    await settle(page)
    await page.getByRole('region', { name: 'Listado de productos' }).getByRole('link').first().click()
    await expect(page).toHaveURL(/\/productos\/[0-9a-f-]{36}$/)
    await settle(page)
    await expectAccessibleLayout(page)
    await page.getByRole('button', { name: 'Administrar categorías' }).click()
    await checkDialog(page, page.getByRole('dialog', { name: 'Administrar categorías' }))

    await page.goto('/inventario')
    await settle(page)
    await page.getByRole('button', { name: 'Configurar alertas' }).click()
    await checkDialog(page, page.getByRole('dialog', { name: 'Configurar alertas' }))
    await page.getByRole('button', { name: /^(Reponer|Reponer urgente) / }).filter({ visible: true }).first().click()
    await checkDialog(page, page.getByRole('dialog'))

    await page.goto('/cuenta')
    await settle(page)
    await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click()
    await checkDialog(page, page.getByRole('dialog', { name: '¿Eliminar tu cuenta?' }))
  })

  test('paso 1 de una cuenta nueva y bandeja de soporte', async ({ page }) => {
    const register = await page.request.post('/api/v1/auth/register', {
      data: { name: 'Luis Soto', email: `e2e-qa-${randomUUID().slice(0, 8)}@pyme.example`, password: PASSWORD, acceptPrivacy: true },
    })
    expect(register.status()).toBe(201)
    await check(page, '/onboarding')

    await page.context().clearCookies()
    await page.goto('/login')
    await login(page, SUPPORT_ACCOUNT.email, SUPPORT_ACCOUNT.password)
    await expect(page).toHaveURL(/\/admin\/soporte/)
    await settle(page)
    await expectAccessibleLayout(page)
  })
})

/** Avanza con Tab hasta que el elemento tiene el foco (falla si no llega en `max` pasos). */
async function tabTo(page: Page, target: Locator, max = 80): Promise<void> {
  for (let step = 0; step < max; step++) {
    await page.keyboard.press('Tab')
    if (await target.evaluate((element) => element === document.activeElement).catch(() => false)) return
  }
  throw new Error(`El teclado no llegó a ${target.toString()} en ${max} pasos`)
}

test.describe('solo teclado (1440 px)', () => {
  test.beforeEach(async ({ page }) => page.setViewportSize({ width: 1440, height: 900 }))

  test('entrar, crear un producto y avanzar un pedido sin mouse', async ({ page }) => {
    const id = randomUUID().slice(0, 8)
    const email = `e2e-teclado-${id}@pyme.example`
    const register = await page.request.post('/api/v1/auth/register', {
      data: { name: 'Rosa Pérez', email, password: PASSWORD, acceptPrivacy: true },
    })
    expect(register.status()).toBe(201)
    const headers = { authorization: `Bearer ${(await register.json()).accessToken as string}` }
    const store = await page.request.post('/api/v1/stores', {
      headers,
      data: { name: `Panadería ${id}`, category: 'panaderia', whatsapp: '9 1234 5678' },
    })
    expect(store.status()).toBe(201)
    await page.context().clearCookies()

    // 1. Iniciar sesión.
    await page.goto('/login')
    await settle(page)
    await tabTo(page, page.getByLabel('Correo'))
    await page.keyboard.type(email)
    await tabTo(page, page.getByLabel(/^Contraseña/))
    await page.keyboard.type(PASSWORD)
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/dashboard')
    await settle(page)

    // 2. Crear un producto desde el menú.
    await tabTo(page, page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Productos' }))
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/productos')
    await settle(page)
    await tabTo(page, page.getByRole('main').getByRole('link', { name: 'Agregar producto' }).first())
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/productos/nuevo')
    await settle(page)
    await tabTo(page, page.getByRole('textbox', { name: 'Nombre', exact: true }))
    await page.keyboard.type('Marraqueta')
    await tabTo(page, page.getByLabel('Precio'))
    await page.keyboard.type('1500')
    await tabTo(page, page.getByLabel('Unidades disponibles'))
    await page.keyboard.type('40')
    await tabTo(page, page.getByRole('button', { name: 'Agregar producto' }))
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/productos')
    await expect(page.getByText('Agregaste "Marraqueta" a tu catálogo.').first()).toBeVisible()

    // 3. Aceptar un pedido que llegó por WhatsApp.
    const product = await page.request.get('/api/v1/products', { headers })
    const productId = ((await product.json()).items as { id: string }[])[0]?.id
    const created = await page.request.post('/api/v1/orders', {
      headers,
      data: { customerName: 'Juan Pérez', customerPhone: '', customerEmail: '', channel: 'whatsapp', items: [{ productId, quantity: 2 }] },
    })
    expect(created.status()).toBe(201)
    const { orderCode } = (await created.json()).order as { orderCode: string }

    await tabTo(page, page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Pedidos' }))
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/pedidos')
    await settle(page)
    await tabTo(page, page.getByRole('button', { name: `Aceptar pedido ${orderCode}` }).filter({ visible: true }).first())
    await page.keyboard.press('Enter')
    await expect(page.getByText(`Pedido ${orderCode} aceptado`).first()).toBeVisible()
    await expect(page.getByRole('table', { name: /Tus pedidos/ }).getByRole('row', { name: /Juan Pérez/ })).toContainText('En preparación')
  })
})
