import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { allowHttpErrors, expect, test } from './fixtures'
import { expectAccessibleLayout, NO_SESSION, NO_STORE, waitForFonts } from './helpers'

/** Spec 1B-2 contra la API real: onboarding de 4 pasos, retomar, omitir, errores y enlace de la vitrina. */

const CAPTURES = resolve(import.meta.dirname, '../../docs/capturas/1B-2')
const PASSWORD = 'Hallullas del barrio 2026'

test.use(allowHttpErrors(NO_SESSION, NO_STORE))

/**
 * Cuenta nueva por prueba (la BD de pruebas conserva las anteriores). Se registra con la API desde el
 * contexto del navegador: la cookie de refresh queda en él y la app recupera la sesión al cargar.
 */
async function newAccount(page: Page): Promise<{ id: string; storeName: string }> {
  const id = randomUUID().slice(0, 8)
  const res = await page.request.post('/api/v1/auth/register', {
    data: { name: 'Rosa Pérez', email: `e2e-onboarding-${id}@pyme.example`, password: PASSWORD, acceptPrivacy: true },
  })
  expect(res.status()).toBe(201)
  return { id, storeName: `Almacén ${id}` }
}

const heading = (page: Page) => page.getByRole('heading', { level: 1 })
const continueButton = (page: Page) => page.getByRole('button', { name: /^Continuar/ })
const saveLater = (page: Page) => page.getByRole('button', { name: 'Guardar y continuar después' })

async function fillStep1(page: Page, storeName: string, whatsapp = '9 8765 4321') {
  await page.getByLabel('Nombre de tu negocio').fill(storeName)
  await page.getByLabel('¿Qué vendes?').selectOption({ label: 'Alimentos y abarrotes' })
  await page.getByLabel('Teléfono de contacto (WhatsApp)').fill(whatsapp)
}

async function fillProduct(page: Page) {
  await page.getByLabel('Nombre del producto').fill('Marraqueta')
  await page.getByLabel('Precio').fill('2.500')
  await page.getByLabel('Unidades disponibles').fill('20')
}

test('flujo completo: sin tienda lleva al paso 1 y al terminar muestra el enlace para compartir (criterios 1, 4, 5, 6 y 7)', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const { id, storeName } = await newAccount(page)

  // Sin tienda, una pantalla privada lleva al onboarding (decisión 2).
  await page.goto('/pedidos')
  await expect(page).toHaveURL('/onboarding')
  await expect(heading(page)).toHaveText('¡Bienvenido/a a DigitalizaTuPyme!')
  await expect(page.getByRole('progressbar', { name: 'Paso 1 de 4' })).toHaveAttribute('aria-valuenow', '1')

  await fillStep1(page, storeName)
  await continueButton(page).click()

  await expect(heading(page)).toHaveText('Elige los colores de tu tienda')
  await expect(heading(page)).toBeFocused()
  await page.getByText('Terracota').click()
  await expect(page.getByRole('radio', { name: 'Terracota' })).toBeChecked()
  await expect(page.getByRole('region', { name: 'Vista previa' })).toContainText('Vista previa con la paleta Terracota')
  await continueButton(page).click()

  await expect(heading(page)).toHaveText('Agrega tu primer producto')
  await expect(page.getByRole('checkbox', { name: 'Mostrar en mi vitrina', exact: true })).toBeChecked()
  await fillProduct(page)
  await continueButton(page).click()

  await expect(heading(page)).toHaveText('¿Cómo te pagan tus clientes?')
  await page.getByRole('checkbox', { name: 'Efectivo', exact: true }).check()
  await page.getByRole('checkbox', { name: 'Transferencia', exact: true }).check()
  await page.getByRole('button', { name: 'Terminar y ver mi tienda' }).click()

  await expect(page).toHaveURL('/dashboard')
  const ready = page.getByRole('region', { name: '¡Tu tienda está lista!' })
  await expect(ready).toContainText('Comparte este enlace con tus clientes')
  const url = `${new URL(page.url()).origin}/t/almacen-${id}`
  await expect(ready.getByLabel('Enlace de tu tienda')).toHaveValue(url)
  await ready.getByRole('button', { name: 'Copiar enlace' }).click()
  await expect(ready.getByText('Enlace copiado.')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url)
  const share = ready.getByRole('link', { name: /Compartir por WhatsApp/ })
  await expect(share).toHaveAttribute('href', `https://wa.me/?text=${encodeURIComponent(`¡Visita mi tienda ${storeName}! ${url}`)}`)
  await expect(share).toHaveAttribute('target', '_blank')
  await expect(ready.getByRole('link', { name: 'Ver mi vitrina' })).toHaveCount(0)

  // Con el onboarding completo, /onboarding lleva al dashboard.
  await page.goto('/onboarding')
  await expect(page).toHaveURL('/dashboard')
})

test('salir en el paso 2 y volver lo retoma con lo guardado; "Atrás" muestra el paso 1 (criterios 2 y 7)', async ({ page }) => {
  const { storeName } = await newAccount(page)
  await page.goto('/onboarding')
  await fillStep1(page, storeName)
  await continueButton(page).click()
  await expect(heading(page)).toHaveText('Elige los colores de tu tienda')
  await page.getByText('Bosque').click()
  await saveLater(page).click()

  await expect(page).toHaveURL('/dashboard')
  const card = page.getByRole('region', { name: 'Termina de configurar tu tienda (paso 2 de 4)' })
  await expect(card).toBeVisible()
  await page.reload()
  await card.getByRole('link', { name: 'Continuar configuración' }).click()

  await expect(page).toHaveURL('/onboarding')
  await expect(heading(page)).toHaveText('Elige los colores de tu tienda')
  await expect(page.getByRole('radio', { name: 'Bosque' })).toBeChecked()

  await page.getByRole('button', { name: 'Volver al paso anterior' }).click()
  await expect(heading(page)).toHaveText('¡Bienvenido/a a DigitalizaTuPyme!')
  await expect(page.getByLabel('Nombre de tu negocio')).toHaveValue(storeName)
  await expect(page.getByLabel('¿Qué vendes?')).toHaveValue('alimentos')
  await expect(page.getByLabel('Teléfono de contacto (WhatsApp)')).toHaveValue('9 8765 4321')

  await page.reload()
  await expect(heading(page)).toHaveText('Elige los colores de tu tienda')
})

test('errores asociados a su campo; el paso 2 se puede omitir (criterios 3 y 4)', async ({ page }) => {
  const { storeName } = await newAccount(page)
  await page.goto('/onboarding')

  await continueButton(page).click()
  const name = page.getByLabel('Nombre de tu negocio')
  await expect(name).toBeFocused()
  await expect(name).toHaveAccessibleDescription(/Ingresa el nombre de tu negocio\./)
  await expect(page.getByLabel('¿Qué vendes?')).toHaveAccessibleDescription(/Selecciona un rubro\./)

  await fillStep1(page, storeName, '8 1234 5678')
  await continueButton(page).click()
  const phone = page.getByLabel('Teléfono de contacto (WhatsApp)')
  await expect(phone).toBeFocused()
  await expect(phone).toHaveAccessibleDescription(/Ingresa un celular chileno de 9 dígitos que empiece con 9\./)
  await phone.fill('9 1234 5678')
  await continueButton(page).click()

  await page.getByRole('button', { name: 'Omitir por ahora' }).click()
  await expect(heading(page)).toHaveText('Agrega tu primer producto')

  await page.getByLabel('Nombre del producto').fill('Pan')
  await page.getByLabel('Precio').fill('2,5')
  await page.getByLabel('Unidades disponibles').fill('3')
  await continueButton(page).click()
  const price = page.getByLabel('Precio')
  await expect(price).toBeFocused()
  await expect(price).toHaveAccessibleDescription(/sin decimales/)
})

const VIEWPORTS = [
  { name: '1920', width: 1920, height: 1080 },
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
] as const

for (const viewport of VIEWPORTS) {
  test(`a ${viewport.width} px: axe, sin scroll horizontal y capturas de cada paso (criterio 9)`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    const shot = async (screen: string) => {
      await waitForFonts(page)
      await expectAccessibleLayout(page)
      await page.screenshot({ path: `${CAPTURES}/${screen}-${viewport.name}.png`, fullPage: true })
    }
    const { storeName } = await newAccount(page)
    await page.goto('/onboarding')
    await expect(heading(page)).toHaveText('¡Bienvenido/a a DigitalizaTuPyme!')
    await shot('paso-1')
    await continueButton(page).click()
    await expect(page.getByLabel('Nombre de tu negocio')).toBeFocused()
    await shot('paso-1-errores')

    await fillStep1(page, storeName)
    await continueButton(page).click()
    await expect(heading(page)).toHaveText('Elige los colores de tu tienda')
    await page.getByText('Lavanda').click()
    await shot('paso-2')
    await continueButton(page).click()

    await expect(heading(page)).toHaveText('Agrega tu primer producto')
    await fillProduct(page)
    await shot('paso-3')
    await continueButton(page).click()

    await expect(heading(page)).toHaveText('¿Cómo te pagan tus clientes?')
    await page.getByRole('checkbox', { name: 'A coordinar por WhatsApp', exact: true }).check()
    await shot('paso-4')
    await page.getByRole('button', { name: 'Terminar y ver mi tienda' }).click()

    await expect(page.getByRole('region', { name: '¡Tu tienda está lista!' })).toBeVisible()
    await shot('tienda-lista')
  })
}
