import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { DEMO_ACCOUNT, e2eUser, SUPPORT_ACCOUNT } from './api-server'
import { allowHttpErrors, expect, test } from './fixtures'
import { BAD_LOGIN, expectAccessibleLayout, login, NO_SESSION, waitForFonts } from './helpers'

/**
 * Spec 4D-1 contra la API real: editar los datos, pedir ayuda y verla respondida desde la bandeja del equipo,
 * la encuesta NPS, descargar los datos y eliminar la cuenta.
 */

const CAPTURES = resolve(import.meta.dirname, '../../docs/capturas/4D-1')
const PASSWORD = 'Verduras frescas del valle 2026'
// Eliminar la cuenta con la contraseña incorrecta: 401 es la respuesta esperada.
const WRONG_PASSWORD = { status: 401, url: /\/api\/v1\/account\/me$/ }

test.use(allowHttpErrors(NO_SESSION, BAD_LOGIN, WRONG_PASSWORD))

interface Account {
  email: string
  storeName: string
  token: string
}

/** Cuenta nueva con su tienda; la sesión queda abierta en el navegador (cookie del registro). */
async function newAccount(page: Page): Promise<Account> {
  const id = randomUUID().slice(0, 8)
  const email = `e2e-cuenta-${id}@pyme.example`
  const storeName = `Verdulería ${id}`
  const register = await page.request.post('/api/v1/auth/register', {
    data: { name: 'Pepe Rojas', email, password: PASSWORD, acceptPrivacy: true },
  })
  expect(register.status()).toBe(201)
  const token = (await register.json()).accessToken as string
  const store = await page.request.post('/api/v1/stores', {
    headers: { authorization: `Bearer ${token}` },
    data: { name: storeName, category: 'otro', whatsapp: '9 1234 5678' },
  })
  expect(store.status()).toBe(201)
  return { email, storeName, token }
}

async function createTicket(page: Page, account: Account, subject: string): Promise<void> {
  const res = await page.request.post('/api/v1/support/tickets', {
    headers: { authorization: `Bearer ${account.token}` },
    data: { subject, category: 'catalogo', description: 'Quiero subir fotos desde el celular y no encuentro el botón.' },
  })
  expect(res.status()).toBe(201)
}

/** Cierra la sesión del navegador (sin pasar por la UI) e inicia otra. */
async function switchTo(page: Page, email: string, password: string, home: RegExp): Promise<void> {
  await page.context().clearCookies()
  await page.goto('/login')
  await login(page, email, password)
  await expect(page).toHaveURL(home)
}

const card = (page: Page, name: string) => page.getByRole('region', { name, exact: true })

test('editar mis datos y los de la tienda; el enlace de la vitrina no cambia (criterio 1)', async ({ page }) => {
  const account = await newAccount(page)
  await page.goto('/cuenta')
  const profile = card(page, 'Tus datos')
  await expect(profile).toContainText(account.email)
  await profile.getByLabel('Nombre').fill('Pepe Rojas Soto')
  await profile.getByRole('button', { name: 'Guardar mis datos' }).click()
  await expect(profile.getByRole('status')).toHaveText('Guardamos tus datos.')

  const store = card(page, 'Tu tienda')
  const link = store.locator('[data-store-link]')
  const before = await link.getAttribute('href')
  await store.getByLabel('Nombre de tu negocio').fill('Verduras del Valle')
  await store.getByLabel('Rubro').selectOption({ label: 'Alimentos y abarrotes' })
  await store.getByRole('textbox', { name: 'WhatsApp' }).fill('9 8765 4321')
  await store.getByLabel('Transferencia').check()
  await store.getByRole('button', { name: 'Guardar tienda' }).click()
  await expect(store.getByRole('status')).toHaveText('Guardamos los datos de tu tienda.')

  await page.reload()
  await expect(card(page, 'Tus datos').getByLabel('Nombre')).toHaveValue('Pepe Rojas Soto')
  await expect(card(page, 'Tu tienda').getByLabel('Nombre de tu negocio')).toHaveValue('Verduras del Valle')
  await expect(card(page, 'Tu tienda').getByRole('textbox', { name: 'WhatsApp' })).toHaveValue('9 8765 4321')
  await expect(card(page, 'Tu tienda').getByLabel('Transferencia')).toBeChecked()
  await expect(card(page, 'Tu tienda').locator('[data-store-link]')).toHaveAttribute('href', before ?? '')

  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hola, Pepe Rojas Soto')
})

test('pedir ayuda, responder desde la bandeja y ver la respuesta (criterio 2)', async ({ page }) => {
  const account = await newAccount(page)
  const subject = `No puedo subir fotos ${randomUUID().slice(0, 6)}`
  await page.goto('/cuenta')
  const support = card(page, 'Soporte')
  await expect(support).toContainText('Aún no nos has escrito')
  await support.getByRole('button', { name: 'Pedir ayuda' }).click()
  await support.getByLabel('Asunto').fill(subject)
  await support.getByLabel('Tema').selectOption({ label: 'Productos e inventario' })
  await support.getByLabel('¿Qué pasa?').fill('Al subir una foto aparece un error y no se guarda.')
  await support.getByRole('button', { name: 'Enviar' }).click()
  await expect(support.getByRole('status')).toContainText('Recibimos tu mensaje')
  const mine = support.locator('[data-ticket]', { hasText: subject })
  await expect(mine.locator('[data-ticket-status]')).toHaveText('Abierto')

  // El equipo de soporte entra directo a su bandeja.
  await switchTo(page, SUPPORT_ACCOUNT.email, SUPPORT_ACCOUNT.password, /\/admin\/soporte$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bandeja de soporte')
  const row = page.locator('[data-inbox-ticket]', { hasText: subject })
  await expect(row).toContainText(account.storeName)
  await row.getByRole('button', { name: /^Responder/ }).click()
  const dialog = page.getByRole('dialog', { name: subject })
  await expect(dialog).toContainText(account.email)
  await dialog.getByLabel('Estado').selectOption({ label: 'Resuelto' })
  await dialog.getByRole('button', { name: 'Guardar' }).click()
  await expect(dialog).toContainText('Para resolver el ticket, escribe una respuesta.')
  await dialog.getByLabel('Respuesta para el emprendedor').fill('Prueba con una foto JPG de menos de 5 MB.')
  await dialog.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('status')).toContainText(`Guardamos el ticket "${subject}".`)
  await expect(row).toHaveCount(0)

  await page.getByRole('button', { name: /^Resueltos/ }).click()
  await expect(page).toHaveURL(/\?estado=resuelto$/)
  await expect(page.locator('[data-inbox-ticket]', { hasText: subject })).toContainText('Resuelto')

  // Un emprendedor no entra a la bandeja: vuelve a su Inicio.
  await switchTo(page, account.email, PASSWORD, /\/dashboard$/)
  await page.goto('/admin/soporte')
  await expect(page).toHaveURL(/\/dashboard$/)

  await page.goto('/cuenta')
  const answered = card(page, 'Soporte').locator('[data-ticket]', { hasText: subject })
  await expect(answered.locator('[data-ticket-status]')).toHaveText('Resuelto')
  await expect(answered.locator('[data-ticket-reply]')).toContainText('Prueba con una foto JPG de menos de 5 MB.')
})

test('encuesta NPS: "Ahora no" la oculta 30 días; responderla agradece y no vuelve (criterio 3)', async ({ page }) => {
  await page.goto('/login')
  await login(page, e2eUser('nps').email)
  await expect(page).toHaveURL(/\/dashboard$/)
  const nps = page.locator('[data-nps]')
  await expect(nps).toContainText('¿Qué tan probable es que recomiendes DigitalizaTuPyme a otro emprendedor?')

  await nps.getByRole('button', { name: 'Ahora no' }).click()
  await expect(nps).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(nps).toHaveCount(0)

  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await nps.getByRole('button', { name: 'Enviar respuesta' }).click()
  await expect(nps.getByRole('alert')).toHaveText('Elige un número del 0 al 10.')
  await nps.getByText('8', { exact: true }).click()
  await expect(nps.getByRole('radio', { name: '8', exact: true })).toBeChecked()
  await nps.getByLabel('¿Por qué? (opcional)').fill('Me ordenó el inventario.')
  await nps.getByRole('button', { name: 'Enviar respuesta' }).click()
  await expect(nps.getByRole('heading', { name: '¡Gracias!' })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(nps).toHaveCount(0)
})

test('descargar mis datos y eliminar la cuenta (criterio 4)', async ({ page }) => {
  const account = await newAccount(page)
  await page.goto('/cuenta')
  const privacy = card(page, 'Privacidad y datos')

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    privacy.getByRole('button', { name: 'Descargar mis datos' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^mis-datos-digitalizatupyme-\d{4}-\d{2}-\d{2}\.json$/)

  await privacy.getByRole('button', { name: 'Eliminar mi cuenta' }).click()
  const dialog = page.getByRole('dialog', { name: '¿Eliminar tu cuenta?' })
  await dialog.getByRole('button', { name: 'Eliminar mi cuenta' }).click()
  await expect(dialog).toContainText('Escribe ELIMINAR para confirmar.')

  await dialog.getByLabel('Tu contraseña').fill('otra contraseña cualquiera')
  await dialog.getByLabel('Escribe ELIMINAR para confirmar').fill('ELIMINAR')
  await dialog.getByRole('button', { name: 'Eliminar mi cuenta' }).click()
  await expect(dialog).toContainText('La contraseña no es correcta.')
  // La sesión sigue abierta: la 401 no se trató como sesión vencida.
  await expect(page).toHaveURL(/\/cuenta$/)

  await dialog.getByLabel('Tu contraseña').fill(PASSWORD)
  await dialog.getByRole('button', { name: 'Eliminar mi cuenta' }).click()
  await expect(page).toHaveURL('/?cuenta=eliminada')
  await expect(page.locator('[data-account-deleted]')).toContainText('Tu cuenta fue eliminada.')

  await page.goto('/cuenta')
  await expect(page).toHaveURL(/\/login/)
  await login(page, account.email, PASSWORD)
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page).toHaveURL(/\/login/)
})

const VIEWPORTS = [
  { name: '1920', width: 1920, height: 1080 },
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
] as const

for (const viewport of VIEWPORTS) {
  test(`a ${viewport.width} px: axe, sin scroll horizontal y capturas (criterio 5)`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    const shot = async (screen: string, fullPage = true) => {
      await waitForFonts(page)
      await expectAccessibleLayout(page)
      await page.screenshot({ path: `${CAPTURES}/${screen}-${viewport.name}.png`, fullPage })
    }

    const account = await newAccount(page)
    const subject = `¿Cómo cambio mis colores? ${randomUUID().slice(0, 6)}`
    await createTicket(page, account, subject)
    await page.goto('/cuenta')
    await expect(card(page, 'Soporte').locator('[data-ticket]', { hasText: subject })).toBeVisible()
    await shot('cuenta')

    await card(page, 'Privacidad y datos').getByRole('button', { name: 'Eliminar mi cuenta' }).click()
    await expect(page.getByRole('dialog', { name: '¿Eliminar tu cuenta?' })).toBeVisible()
    await shot('eliminar-cuenta', false)

    await switchTo(page, DEMO_ACCOUNT.email, DEMO_ACCOUNT.password, /\/dashboard$/)
    await page.locator('[data-nps]').scrollIntoViewIfNeeded()
    await shot('inicio-encuesta-nps')

    await switchTo(page, SUPPORT_ACCOUNT.email, SUPPORT_ACCOUNT.password, /\/admin\/soporte$/)
    const row = page.locator('[data-inbox-ticket]', { hasText: subject })
    await expect(row).toBeVisible()
    await shot('bandeja-soporte')
    await row.getByRole('button', { name: /^Responder/ }).click()
    await expect(page.getByRole('dialog', { name: subject })).toBeVisible()
    await shot('responder-ticket', false)
  })
}
