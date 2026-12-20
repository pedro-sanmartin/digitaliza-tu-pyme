import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import type { APIRequestContext, Page } from '@playwright/test'
import { allowHttpErrors, expect, test } from './fixtures'
import { expectAccessibleLayout, NO_SESSION, waitForFonts } from './helpers'

/** Spec 3A-2 contra la API real: pantalla P6, avanzar pedidos, detalle, cancelar y "Nuevo pedido". */

const CAPTURES = resolve(import.meta.dirname, '../../docs/capturas/3A-2')
const PASSWORD = 'Hallullas del barrio 2026'

test.use(allowHttpErrors(NO_SESSION))

interface Store {
  headers: Record<string, string>
  products: Record<string, string>
}

const PRODUCTS = [
  { name: 'Marraqueta', priceClp: 1500, stock: 45 },
  { name: 'Hallulla', priceClp: 1200, stock: 38 },
  { name: 'Torta de chocolate', priceClp: 12000, stock: 3 },
  { name: 'Sopaipillas', priceClp: 350, stock: 20 },
]

/** Cuenta nueva con su tienda y productos, creada desde el contexto del navegador (la app recupera la sesión). */
async function newStore(page: Page): Promise<Store> {
  const id = randomUUID().slice(0, 8)
  const register = await page.request.post('/api/v1/auth/register', {
    data: { name: 'Rosa Pérez', email: `e2e-pedidos-${id}@pyme.example`, password: PASSWORD, acceptPrivacy: true },
  })
  expect(register.status()).toBe(201)
  const headers = { authorization: `Bearer ${(await register.json()).accessToken as string}` }
  const store = await page.request.post('/api/v1/stores', {
    headers,
    data: { name: `Panadería ${id}`, category: 'panaderia', whatsapp: '9 1234 5678' },
  })
  expect(store.status()).toBe(201)
  const products: Record<string, string> = {}
  for (const product of PRODUCTS) {
    const res = await page.request.post('/api/v1/products', { headers, data: { published: true, ...product } })
    expect(res.status()).toBe(201)
    products[product.name] = (await res.json()).product.id as string
  }
  return { headers, products }
}

interface OrderInput {
  customerName: string
  customerPhone?: string
  items: [string, number][]
}

async function createOrder(request: APIRequestContext, store: Store, input: OrderInput): Promise<{ id: string; orderCode: string }> {
  const res = await request.post('/api/v1/orders', {
    headers: store.headers,
    data: {
      customerName: input.customerName,
      customerPhone: input.customerPhone ?? '',
      customerEmail: '',
      channel: 'whatsapp',
      items: input.items.map(([name, quantity]) => ({ productId: store.products[name], quantity })),
    },
  })
  expect(res.status()).toBe(201)
  return (await res.json()).order as { id: string; orderCode: string }
}

async function setStock(request: APIRequestContext, store: Store, name: string, stock: number): Promise<void> {
  const res = await request.post(`/api/v1/inventory/${store.products[name]}/adjust`, {
    headers: store.headers,
    data: { stock, reason: 'Conteo' },
  })
  expect(res.ok()).toBe(true)
}

const table = (page: Page) => page.getByRole('table', { name: /Tus pedidos/ })
const summary = (page: Page) => page.getByRole('region', { name: 'Resumen de pedidos' })
const notice = (page: Page) => page.getByText(/^Pedido \S+ (aceptado|despachado|entregado|cancelado|creado)$/).first()

test.describe('escritorio (1440 px)', () => {
  test.beforeEach(async ({ page }) => page.setViewportSize({ width: 1440, height: 900 }))

  test('lista, contadores, filtros y búsqueda en la URL (criterio 1)', async ({ page }) => {
    const store = await newStore(page)
    await createOrder(page.request, store, { customerName: 'Juan Pérez', items: [['Marraqueta', 2]] })
    await createOrder(page.request, store, { customerName: 'Carmen Silva', items: [['Hallulla', 10], ['Marraqueta', 1]] })
    await page.goto('/pedidos')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pedidos')
    await expect(summary(page).getByRole('link', { name: /Nuevos 2/ })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Todos (2)' })).toHaveAttribute('aria-pressed', 'true')
    const rows = table(page).getByRole('rowheader')
    await expect(rows).toHaveCount(2)
    await expect(rows.first()).toContainText('0002')
    await expect(table(page).getByRole('row', { name: /Carmen Silva/ })).toContainText('10 Hallulla + 1 Marraqueta')

    await page.getByRole('searchbox', { name: 'Buscar pedido' }).fill('Juan')
    await expect(page).toHaveURL('/pedidos?buscar=Juan')
    // Buscar no saca el foco del campo (antes saltaba al título al cambiar la URL).
    await expect(page.getByRole('searchbox', { name: 'Buscar pedido' })).toBeFocused()
    await expect(rows).toHaveCount(1)
    await page.getByRole('button', { name: 'Despachados (0)' }).click()
    await expect(page).toHaveURL('/pedidos?buscar=Juan&estado=despachado')
    await expect(page.getByRole('heading', { name: 'No hay pedidos con este filtro' })).toBeVisible()
    await page.getByRole('button', { name: 'Ver todos' }).click()
    await expect(page).toHaveURL('/pedidos')
    await expect(rows).toHaveCount(2)
  })

  test('aceptar con un clic, despachar con confirmación (baja el stock) y entregar (criterio 2)', async ({ page }) => {
    const store = await newStore(page)
    const order = await createOrder(page.request, store, { customerName: 'Ana Muñoz', items: [['Torta de chocolate', 1], ['Marraqueta', 2]] })
    await page.goto('/pedidos')

    await page.getByRole('button', { name: `Aceptar pedido ${order.orderCode}` }).first().click()
    await expect(notice(page)).toHaveText(`Pedido ${order.orderCode} aceptado`)
    await expect(table(page).getByRole('row', { name: /Ana Muñoz/ })).toContainText('En preparación')

    await table(page).getByRole('button', { name: `Marcar despachado pedido ${order.orderCode}` }).click()
    const confirm = page.getByRole('dialog', { name: `Despachar el pedido ${order.orderCode}` })
    await expect(confirm).toContainText('Se descontarán de tu stock: 1 Torta de chocolate, 2 Marraqueta.')
    await confirm.getByRole('button', { name: 'Sí, despachar' }).click()
    await expect(confirm).toBeHidden()
    await expect(notice(page)).toHaveText(`Pedido ${order.orderCode} despachado`)

    await table(page).getByRole('button', { name: `Marcar entregado pedido ${order.orderCode}` }).click()
    await expect(notice(page)).toHaveText(`Pedido ${order.orderCode} entregado`)
    await expect(summary(page).getByRole('link', { name: /Entregados hoy 1/ })).toBeVisible()
    await expect(table(page).getByRole('row', { name: /Ana Muñoz/ }).getByRole('button')).toHaveText(['Detalle'])

    // El inventario refleja el despacho.
    await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Inventario' }).click()
    await expect(page.getByRole('table', { name: /Stock de tus productos/ }).getByRole('row', { name: /Torta de chocolate/ })).toContainText('2')
  })

  test.describe('sin stock al despachar', () => {
    test.use(allowHttpErrors(NO_SESSION, { status: 409, url: /\/api\/v1\/orders\/[^/]+\/status$/ }))

    test('el mensaje nombra el producto y el pedido no cambia (criterio 3)', async ({ page }) => {
      const store = await newStore(page)
      const order = await createOrder(page.request, store, { customerName: 'Pedro González', items: [['Sopaipillas', 20]] })
      await page.request.patch(`/api/v1/orders/${order.id}/status`, { headers: store.headers, data: { status: 'en_preparacion' } })
      await setStock(page.request, store, 'Sopaipillas', 0)
      await page.goto('/pedidos')

      await table(page).getByRole('button', { name: `Marcar despachado pedido ${order.orderCode}` }).click()
      const confirm = page.getByRole('dialog', { name: `Despachar el pedido ${order.orderCode}` })
      await confirm.getByRole('button', { name: 'Sí, despachar' }).click()
      await expect(confirm.getByRole('alert')).toContainText('Sopaipillas está agotado; el pedido lleva 20.')
      await confirm.getByRole('button', { name: 'Volver' }).click()
      await expect(table(page).getByRole('row', { name: /Pedro González/ })).toContainText('En preparación')
    })
  })

  test('el detalle se abre con ?pedido=, ofrece WhatsApp y cancela con motivo (criterio 4)', async ({ page }) => {
    const store = await newStore(page)
    const order = await createOrder(page.request, store, {
      customerName: 'Carmen Silva',
      customerPhone: '9 8765 4321',
      items: [['Hallulla', 10]],
    })
    await page.goto('/pedidos')

    const opener = table(page).getByRole('button', { name: `Ver detalle del pedido ${order.orderCode}` })
    await opener.click()
    await expect(page).toHaveURL(`/pedidos?pedido=${order.id}`)
    const dialog = page.getByRole('dialog', { name: `Pedido ${order.orderCode}` })
    await expect(dialog).toContainText('+56 9 8765 4321')
    await expect(dialog).toContainText('10 × Hallulla')
    await expect(dialog.getByRole('link', { name: /Escribir por WhatsApp/ })).toHaveAttribute('href', 'https://wa.me/56987654321')

    await dialog.getByRole('button', { name: 'Cancelar pedido' }).click()
    const confirm = page.getByRole('dialog', { name: `Cancelar el pedido ${order.orderCode}` })
    await confirm.getByRole('textbox', { name: 'Motivo (opcional)' }).fill('La clienta no podrá retirarlo')
    await confirm.getByRole('button', { name: 'Sí, cancelar pedido' }).click()
    await expect(confirm).toBeHidden()
    await expect(dialog.getByRole('status')).toHaveText(`Pedido ${order.orderCode} cancelado`)
    await expect(dialog.getByRole('status')).toBeFocused()
    await expect(dialog).toContainText('Cancelado')
    await expect(dialog.getByRole('button', { name: 'Cancelar pedido' })).toHaveCount(0)

    await dialog.getByRole('button', { name: 'Cerrar' }).click()
    await expect(page).toHaveURL('/pedidos')
    await expect(opener).toBeFocused()
    await expect(page.getByRole('button', { name: 'Cancelados (1)' })).toBeVisible()
  })

  test.describe('pedido inexistente', () => {
    test.use(allowHttpErrors(NO_SESSION, { status: 404, url: /\/api\/v1\/orders\/[0-9a-f-]{36}$/ }))

    test('un pedido que no existe muestra "No encontramos ese pedido"', async ({ page }) => {
      await newStore(page)
      await page.goto(`/pedidos?pedido=${randomUUID()}`)
      await expect(page.getByRole('dialog', { name: 'Pedido no encontrado' })).toContainText('No encontramos ese pedido')
    })
  })

  test('desde el Inicio, un pedido de "Últimos pedidos" abre su detalle (criterio 6)', async ({ page }) => {
    const store = await newStore(page)
    const order = await createOrder(page.request, store, { customerName: 'Luis Rojas', items: [['Marraqueta', 3]] })
    await page.goto('/dashboard')
    await page.getByRole('region', { name: 'Últimos pedidos' }).getByRole('link', { name: new RegExp(order.orderCode) }).click()
    await expect(page).toHaveURL(`/pedidos?pedido=${order.id}`)
    await expect(page.getByRole('dialog', { name: `Pedido ${order.orderCode}` })).toContainText('3 × Marraqueta')
  })
})

test('"Nuevo pedido" valida, no deja agregar agotados y abre el pedido creado (criterio 5)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const store = await newStore(page)
  await createOrder(page.request, store, { customerName: 'Juan Pérez', items: [['Marraqueta', 1]] })
  await setStock(page.request, store, 'Sopaipillas', 0)
  await page.goto('/pedidos')

  // En móvil el botón va al final de la lista.
  await page.getByRole('region', { name: 'Acciones de pedidos' }).getByRole('link', { name: 'Nuevo pedido' }).click()
  await expect(page).toHaveURL('/pedidos/nuevo')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nuevo pedido')

  await page.getByRole('button', { name: 'Guardar pedido' }).click()
  await expect(page.getByRole('alert')).toHaveText('Revisa los datos marcados.')
  await expect(page.getByRole('textbox', { name: 'Nombre' })).toBeFocused()
  await expect(page.getByText('Agrega al menos un producto.')).toBeVisible()

  const results = page.getByRole('list', { name: 'Productos para agregar' })
  await expect(results.getByRole('button', { name: 'Agregar Sopaipillas (agotado)' })).toBeDisabled()
  await page.getByRole('searchbox', { name: 'Buscar producto para agregar' }).fill('Hall')
  await expect(results.getByRole('listitem')).toHaveCount(1)
  await results.getByRole('button', { name: 'Agregar Hallulla' }).click()
  await expect(page.getByRole('textbox', { name: 'Cantidad de Hallulla' })).toBeFocused()
  await page.getByRole('textbox', { name: 'Cantidad de Hallulla' }).fill('50')
  await expect(page.getByText('Solo quedan 38 unidades.')).toBeVisible()
  await page.getByRole('textbox', { name: 'Cantidad de Hallulla' }).fill('5')
  await expect(page.getByRole('region', { name: 'En el pedido' })).toContainText('$6.000')

  await page.getByRole('textbox', { name: 'Nombre' }).fill('Rosa Pinto')
  await page.getByRole('textbox', { name: 'Celular' }).fill('9 8765 4321')
  await page.getByRole('radio', { name: 'WhatsApp' }).check()
  await page.getByRole('button', { name: 'Guardar pedido' }).click()

  await expect(page).toHaveURL(/\/pedidos\?pedido=[0-9a-f-]{36}$/)
  const dialog = page.getByRole('dialog', { name: /^Pedido \S*0002$/ })
  await expect(dialog).toContainText('5 × Hallulla')
  await expect(dialog.getByRole('status')).toHaveText(/^Pedido \S*0002 creado$/)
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
    const store = await newStore(page)
    const first = await createOrder(page.request, store, { customerName: 'Juan Pérez', customerPhone: '9 8765 4321', items: [['Marraqueta', 2]] })
    const second = await createOrder(page.request, store, { customerName: 'Ana Muñoz', items: [['Torta de chocolate', 1]] })
    await createOrder(page.request, store, { customerName: 'Carmen Silva', items: [['Hallulla', 10], ['Marraqueta', 5]] })
    await page.request.patch(`/api/v1/orders/${second.id}/status`, { headers: store.headers, data: { status: 'en_preparacion' } })

    await page.goto('/pedidos')
    await expect(page.getByText('Carmen Silva').locator('visible=true')).toBeVisible()
    await shot('pedidos')

    await page.goto(`/pedidos?pedido=${first.id}`)
    await expect(page.getByRole('dialog', { name: `Pedido ${first.orderCode}` })).toContainText('2 × Marraqueta')
    await shot('detalle')
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL('/pedidos')

    await page.getByRole('button', { name: `Marcar despachado pedido ${second.orderCode}` }).locator('visible=true').click()
    await expect(page.getByRole('dialog', { name: `Despachar el pedido ${second.orderCode}` })).toBeVisible()
    await shot('despachar')
    await page.keyboard.press('Escape')

    await page.goto('/pedidos/nuevo')
    await page.getByRole('list', { name: 'Productos para agregar' }).getByRole('button', { name: 'Agregar Hallulla' }).click()
    await page.getByRole('textbox', { name: 'Nombre' }).fill('Rosa Pinto')
    await shot('nuevo-pedido')
  })
}
