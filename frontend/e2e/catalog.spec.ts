import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { e2eUser } from './api-server'
import { allowHttpErrors, expect, test } from './fixtures'
import { expectAccessibleLayout, login, NO_SESSION, waitForFonts } from './helpers'

/** Spec 2A-2 contra la API real: lista P4, filtros en la URL, formulario, categorías, eliminar y límite. */

const CAPTURES = resolve(import.meta.dirname, '../../docs/capturas/2A-2')
const PASSWORD = 'Hallullas del barrio 2026'

test.use(allowHttpErrors(NO_SESSION))

interface SeedProduct {
  name: string
  priceClp: number
  stock: number
  minimumStock?: number
  sku?: string
  category?: string
  published?: boolean
}

/**
 * Cuenta nueva con su tienda y sus productos, creada con la API desde el contexto del navegador: la
 * cookie de refresh queda en él y la app recupera la sesión al cargar.
 */
async function newStore(page: Page, products: SeedProduct[] = []): Promise<void> {
  const id = randomUUID().slice(0, 8)
  const register = await page.request.post('/api/v1/auth/register', {
    data: { name: 'Rosa Pérez', email: `e2e-catalogo-${id}@pyme.example`, password: PASSWORD, acceptPrivacy: true },
  })
  expect(register.status()).toBe(201)
  const headers = { authorization: `Bearer ${(await register.json()).accessToken as string}` }
  const store = await page.request.post('/api/v1/stores', {
    headers,
    data: { name: `Panadería ${id}`, category: 'panaderia', whatsapp: '9 1234 5678' },
  })
  expect(store.status()).toBe(201)

  const categories = new Map<string, number>()
  for (const { category, ...product } of products) {
    if (category && !categories.has(category)) {
      const res = await page.request.post('/api/v1/categories', { headers, data: { name: category } })
      categories.set(category, (await res.json()).category.id as number)
    }
    const res = await page.request.post('/api/v1/products', {
      headers,
      data: { published: true, ...product, categoryId: category ? categories.get(category) : null },
    })
    expect(res.status()).toBe(201)
  }
}

const BAKERY: SeedProduct[] = [
  { name: 'Sopaipillas', priceClp: 350, stock: 0, minimumStock: 20, category: 'Frituras' },
  { name: 'Torta de chocolate', priceClp: 12000, stock: 3, minimumStock: 5, category: 'Pastelería' },
  { name: 'Hallulla', priceClp: 1200, stock: 38, minimumStock: 15, sku: 'PAN-002', category: 'Panes' },
  { name: 'Marraqueta', priceClp: 1500, stock: 45, minimumStock: 20, sku: 'PAN-001', category: 'Panes' },
  { name: 'Café de grano', priceClp: 5900, stock: 12, published: false },
]

const cards = (page: Page) => page.getByRole('region', { name: 'Listado de productos' }).getByRole('article')
const cardNames = (page: Page) => cards(page).getByRole('heading', { level: 3 }).allTextContents()

test('lista con filtros, categoría y búsqueda en la URL; "Atrás" y recargar los mantienen (criterios 1 y 2)', async ({ page }) => {
  await newStore(page, BAKERY)
  await page.goto('/productos')

  await expect(page.getByText('5 de 100 productos usados')).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Uso del catálogo' })).toHaveAttribute('aria-valuenow', '5')
  expect(await cardNames(page)).toEqual(['Café de grano', 'Marraqueta', 'Hallulla', 'Torta de chocolate', 'Sopaipillas'])
  const torta = cards(page).filter({ hasText: 'Torta de chocolate' })
  await expect(torta).toContainText('Stock bajo: 3')
  await expect(torta).toContainText('$12.000')
  await expect(cards(page).filter({ hasText: 'Café de grano' })).toContainText('Oculto')

  await page.getByRole('button', { name: 'Agotado', exact: true }).click()
  await expect(page).toHaveURL('/productos?filtro=agotado')
  await expect.poll(() => cardNames(page)).toEqual(['Sopaipillas'])
  await expect(page.getByRole('button', { name: 'Agotado', exact: true })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Todos', exact: true }).click()
  await page.getByRole('combobox', { name: 'Categoría' }).selectOption({ label: 'Panes' })
  await expect(page).toHaveURL(/categoria=\d+/)
  await expect.poll(() => cardNames(page)).toEqual(['Marraqueta', 'Hallulla'])

  // Búsqueda sin tildes ni mayúsculas, mientras se escribe (decisión 5).
  await page.getByLabel('Buscar producto').fill('MARRA')
  await expect(page).toHaveURL(/buscar=MARRA/)
  await expect.poll(() => cardNames(page)).toEqual(['Marraqueta'])
  await expect(page.getByText('1 producto', { exact: true })).toBeVisible()

  await page.reload()
  await expect(page.getByLabel('Buscar producto')).toHaveValue('MARRA')
  await expect.poll(() => cardNames(page)).toEqual(['Marraqueta'])

  // La búsqueda reemplaza la entrada del historial (no apila una por letra): "Atrás" vuelve a "Todos".
  await page.goBack()
  await expect(page).toHaveURL('/productos')
  await expect(page.getByLabel('Buscar producto')).toHaveValue('')
  await expect(cards(page)).toHaveCount(5)
  await page.goForward()
  await expect.poll(() => cardNames(page)).toEqual(['Marraqueta'])

  await page.getByLabel('Buscar producto').fill('cafe')
  await page.getByLabel('Buscar producto').fill('no existe nada')
  await expect(page.getByRole('heading', { name: 'No encontramos productos' })).toBeVisible()
  await page.getByRole('button', { name: 'Limpiar filtros' }).click()
  await expect(page).toHaveURL('/productos')
  await expect(cards(page)).toHaveCount(5)
})

// El SKU repetido responde 409 a propósito (criterio 3).
test.describe('flujo completo del formulario', () => {
  test.use(allowHttpErrors(NO_SESSION, { status: 409, url: /\/api\/v1\/products$/ }))

  test('vacío → crear con categoría nueva → editar → eliminar (criterios 2, 3, 4 y 5)', async ({ page }) => {
    await newStore(page)
    await page.goto('/productos')
    await expect(page.getByRole('heading', { name: 'Todavía no tienes productos' })).toBeVisible()
    await page.getByRole('main').getByRole('link', { name: 'Agregar producto' }).click()
    await expect(page).toHaveURL('/productos/nuevo')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nuevo producto')

    // Validación en el cliente: precio con decimales (RB-07) y campos obligatorios.
    await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Empanada de pino')
    await page.getByLabel('Precio').fill('2.200,5')
    await page.getByRole('button', { name: 'Agregar producto' }).click()
    await expect(page.getByLabel('Precio')).toBeFocused()
    await expect(page.getByLabel('Precio')).toHaveAccessibleDescription(/sin decimales/)
    await expect(page.getByLabel('Unidades disponibles')).toHaveAttribute('aria-invalid', 'true')

    await page.getByLabel('Precio').fill('2.200')
    await page.getByLabel('Unidades disponibles').fill('18')
    await page.getByLabel('Stock mínimo').fill('10')
    await page.getByLabel('SKU').fill('EMP-01')
    await page.getByLabel('Descripción').fill('Horneada, con pino de carne.')

    await page.getByRole('combobox', { name: 'Categoría' }).selectOption({ label: '+ Nueva categoría' })
    await expect(page.getByLabel('Nombre de la nueva categoría')).toBeFocused()
    await page.getByLabel('Nombre de la nueva categoría').fill('Empanadas')
    await page.getByRole('button', { name: 'Crear categoría' }).click()
    await expect(page.getByRole('combobox', { name: 'Categoría' })).toHaveValue(/\d+/)
    await expect(page.getByRole('combobox', { name: 'Categoría' }).locator('option:checked')).toHaveText('Empanadas')

    await page.getByRole('button', { name: 'Agregar producto' }).click()
    await expect(page).toHaveURL('/productos')
    await expect(page.getByText('Agregaste "Empanada de pino" a tu catálogo.').first()).toBeVisible()
    const card = cards(page).filter({ hasText: 'Empanada de pino' })
    await expect(card).toContainText('$2.200')
    await expect(card).toContainText('Empanadas')

    // SKU repetido → error en su campo (409 de la API).
    await page.goto('/productos/nuevo')
    await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Otra empanada')
    await page.getByLabel('Precio').fill('2000')
    await page.getByLabel('Unidades disponibles').fill('1')
    await page.getByLabel('SKU').fill('EMP-01')
    await page.getByRole('button', { name: 'Agregar producto' }).click()
    await expect(page.getByLabel('SKU')).toHaveAccessibleDescription(/Ya tienes un producto con ese SKU/)
    await page.getByRole('link', { name: 'Cancelar' }).click()

    // Editar: precio y nombre.
    await card.getByRole('link', { name: 'Editar Empanada de pino' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar producto')
    await expect(page.getByText('18 unidades (mínimo 10).')).toBeVisible()
    await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Empanada de pino horneada')
    await page.getByLabel('Precio').fill('2.400')
    await page.getByRole('button', { name: 'Guardar cambios' }).click()
    await expect(page).toHaveURL('/productos')
    const edited = cards(page).filter({ hasText: 'Empanada de pino horneada' })
    await expect(edited).toContainText('$2.400')

    // Administrar categorías: renombrar.
    await edited.getByRole('link', { name: /^Editar/ }).click()
    await page.getByRole('button', { name: 'Administrar categorías' }).click()
    const dialog = page.getByRole('dialog', { name: 'Administrar categorías' })
    await expect(dialog).toContainText('1 producto')
    await dialog.getByRole('button', { name: 'Renombrar Empanadas' }).click()
    await dialog.getByLabel('Nuevo nombre para Empanadas').fill('Empanadas y frituras')
    await dialog.getByRole('button', { name: 'Guardar nombre' }).click()
    await expect(dialog).toContainText('Empanadas y frituras')
    // Borrar: el producto queda sin categoría.
    await dialog.getByRole('button', { name: 'Borrar Empanadas y frituras' }).click()
    await dialog.getByRole('button', { name: 'Borrar categoría' }).click()
    await expect(dialog).toContainText('Todavía no tienes categorías')
    await dialog.getByRole('button', { name: 'Listo' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('combobox', { name: 'Categoría' })).toHaveValue('')
    await page.getByRole('link', { name: 'Cancelar' }).click()
    await expect(cards(page).filter({ hasText: 'Empanada de pino horneada' })).not.toContainText('Empanadas y frituras')

    // Eliminar sin ventas.
    await page.getByRole('button', { name: 'Eliminar Empanada de pino horneada' }).click()
    const confirm = page.getByRole('dialog', { name: '¿Eliminar "Empanada de pino horneada"?' })
    await expect(confirm).toBeVisible()
    await confirm.getByRole('button', { name: 'Eliminar' }).click()
    await expect(confirm).toBeHidden()
    await expect(page.getByText('Eliminaste "Empanada de pino horneada".').first()).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Todavía no tienes productos' })).toBeVisible()
  })
})

test.describe('producto con ventas (criterio 4, decisión 4)', () => {
  test.use(allowHttpErrors(NO_SESSION, { status: 409, url: /\/api\/v1\/products\/[0-9a-f-]+$/ }))

  test('no se elimina: el diálogo ofrece ocultarlo de la vitrina', async ({ page }) => {
    await page.goto('/login')
    await login(page, e2eUser('catalogo-ventas').email)
    await expect(page).toHaveURL('/dashboard')
    await page.goto('/productos')
    await page.getByRole('button', { name: 'Eliminar Pan con ventas' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Eliminar' }).click()
    await expect(dialog.getByRole('heading', { name: 'Este producto tiene ventas' })).toBeVisible()
    await dialog.getByRole('button', { name: 'Ocultar de mi vitrina' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText('"Pan con ventas" quedó oculto de tu vitrina.').first()).toBeVisible()
    await expect(cards(page).filter({ hasText: 'Pan con ventas' })).toContainText('Oculto')
  })
})

test('en el límite del plan "Agregar producto" queda desactivado y "Mejorar plan" abre el aviso (criterio 6)', async ({ page }) => {
  await page.goto('/login')
  await login(page, e2eUser('catalogo-limite').email)
  await expect(page).toHaveURL('/dashboard')
  await page.goto('/productos')
  await expect(page.getByText('100 de 100 productos usados')).toBeVisible()
  await expect(page.getByText(/Llegaste al límite de tu Plan Gratuito/)).toBeVisible()
  const add = page.getByRole('button', { name: 'Agregar producto' })
  await expect(add).toBeDisabled()
  await expect(add).toHaveAccessibleDescription(/Llegaste al límite/)
  await expect(page.getByText('Página 1 de 5')).toBeVisible()
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await expect(page).toHaveURL('/productos?pagina=2')
  await expect(page.getByText('Página 2 de 5')).toBeVisible()

  await page.getByRole('button', { name: 'Mejorar plan' }).click()
  const dialog = page.getByRole('dialog', { name: 'Más productos con el Plan Emprendedor' })
  await expect(dialog).toBeVisible()
  // Spec 4A-1: el precio del Plan Emprendedor sale del catálogo de planes.
  await expect(dialog.locator('[data-plan-price]')).toHaveText(
    'El Plan Emprendedor no tiene límite de productos y cuesta $9.990 al mes.',
  )
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'Mejorar plan' })).toBeFocused()

  await page.goto('/productos/nuevo')
  await expect(page.getByRole('heading', { name: 'Llegaste al límite de tu plan' })).toBeVisible()
})

test.describe('fotos sin Cloudinary configurado (criterio 7)', () => {
  test.use(allowHttpErrors(NO_SESSION, { status: 503, url: /\/api\/v1\/uploads\/signature$/ }))

  test('un archivo no permitido se rechaza en el navegador; sin Cloudinary se avisa y se guarda sin foto', async ({ page }) => {
    await newStore(page)
    await page.goto('/productos/nuevo')
    const upload = page.getByLabel('Subir foto')
    await upload.setInputFiles({ name: 'animada.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') })
    await expect(page.getByRole('alert')).toHaveText('La foto debe ser JPG, PNG o WebP.')
    await upload.setInputFiles({ name: 'enorme.png', mimeType: 'image/png', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) })
    await expect(page.getByRole('alert')).toHaveText('La foto pesa más de 5 MB. Elige una más liviana.')

    await upload.setInputFiles({ name: 'pan.png', mimeType: 'image/png', buffer: Buffer.from('89504e47', 'hex') })
    await expect(page.getByRole('alert')).toHaveText('Las fotos todavía no están disponibles. Intenta más tarde.')

    await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Pan sin foto')
    await page.getByLabel('Precio').fill('900')
    await page.getByLabel('Unidades disponibles').fill('5')
    await page.getByRole('button', { name: 'Agregar producto' }).click()
    await expect(page).toHaveURL('/productos')
    await expect(cards(page).filter({ hasText: 'Pan sin foto' })).toContainText('Sin foto')
  })
})

test.describe('producto inexistente', () => {
  test.use(allowHttpErrors(NO_SESSION, { status: 404, url: /\/api\/v1\/products\/[0-9a-f-]+$/ }))

  test('un id que no existe muestra "No encontramos ese producto"', async ({ page }) => {
    await newStore(page)
    await page.goto(`/productos/${randomUUID()}`)
    await expect(page.getByRole('heading', { name: 'No encontramos ese producto' })).toBeVisible()
    await page.getByRole('link', { name: 'Ver mis productos' }).click()
    await expect(page).toHaveURL('/productos')
  })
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
    await newStore(page, BAKERY)
    await page.goto('/productos')
    await expect(cards(page)).toHaveCount(5)
    if (viewport.name === '390') {
      await page.getByRole('button', { name: 'Filtrar' }).click()
      await expect(page.getByRole('button', { name: 'Más vendidos' })).toBeVisible()
    }
    await shot('lista')

    await page.getByRole('button', { name: 'Eliminar Marraqueta' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await shot('eliminar')
    await page.keyboard.press('Escape')

    await page.goto('/productos?buscar=nada')
    await expect(page.getByRole('heading', { name: 'No encontramos productos' })).toBeVisible()
    await shot('sin-resultados')

    await page.goto('/productos/nuevo')
    await page.getByRole('button', { name: 'Agregar producto' }).click()
    await expect(page.getByRole('textbox', { name: 'Nombre', exact: true })).toBeFocused()
    await shot('formulario-errores')
  })
}
