import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { DEMO_ACCOUNT } from './api-server'
import { allowHttpErrors, expect, test } from './fixtures'
import { expectAccessibleLayout, NO_SESSION, NO_STORE, waitForFonts } from './helpers'

/** Spec 1A-1 contra la API real: landing, registro con consentimiento y páginas legales. */

const CAPTURES = resolve(import.meta.dirname, '../../docs/capturas/1A-1')
const PASSWORD = 'Hallullas del barrio 2026'

/** Correo nuevo en cada corrida: la BD de prueba conserva las cuentas creadas antes. */
const newEmail = () => `e2e-registro-${randomUUID().slice(0, 8)}@pyme.example`

const registerForm = (page: Page) => page.getByRole('form', { name: 'Crear cuenta' })
const submitButton = (page: Page) => registerForm(page).getByRole('button', { name: 'Registrarme gratis' })

async function fillRegister(page: Page, values: { name?: string; email: string; password?: string; accept?: boolean }) {
  const form = registerForm(page)
  await form.getByLabel('Tu nombre').fill(values.name ?? 'Rosa Pérez')
  await form.getByLabel('Correo electrónico').fill(values.email)
  await form.getByLabel(/^Contraseña/).fill(values.password ?? PASSWORD)
  if (values.accept ?? true) await form.getByRole('checkbox', { name: /Acepto los Términos/ }).check()
}

test.use(allowHttpErrors(NO_SESSION, NO_STORE))

test('registro completo: cuenta nueva, sesión iniciada y onboarding, también al recargar (criterio 3)', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle('Tu tienda en línea en 30 minutos · DigitalizaTuPyme')
  await fillRegister(page, { name: 'Rosa Pérez', email: newEmail() })
  await submitButton(page).click()

  await expect(page).toHaveURL('/onboarding')
  await expect(page.getByRole('heading', { level: 1, name: '¡Bienvenido/a a DigitalizaTuPyme!' })).toBeVisible()
  await page.reload()
  await expect(page).toHaveURL('/onboarding')
  await expect(page.getByRole('heading', { level: 1, name: '¡Bienvenido/a a DigitalizaTuPyme!' })).toBeVisible()
})

test('sin aceptar los Términos el botón queda deshabilitado y lo explica (criterio 2)', async ({ page }) => {
  await page.goto('/')
  await fillRegister(page, { email: newEmail(), accept: false })
  await expect(submitButton(page)).toBeDisabled()
  await expect(registerForm(page).getByText('Acepta los Términos y la Política de privacidad para continuar.')).toBeVisible()
  await registerForm(page).getByRole('checkbox', { name: /Acepto los Términos/ }).check()
  await expect(submitButton(page)).toBeEnabled()
})

test('valida en el cliente y asocia cada error a su campo (criterio 4)', async ({ page }) => {
  await page.goto('/')
  await fillRegister(page, { name: ' ', email: 'no-es-correo', password: 'corta' })
  await submitButton(page).click()
  const name = registerForm(page).getByLabel('Tu nombre')
  await expect(name).toBeFocused()
  await expect(name).toHaveAccessibleDescription(/Ingresa tu nombre\./)
  await expect(registerForm(page).getByLabel('Correo electrónico')).toHaveAccessibleDescription(/Ingresa un correo válido\./)
  await expect(registerForm(page).getByLabel(/^Contraseña/)).toHaveAccessibleDescription(/Debe tener al menos 8 caracteres\./)
  await expect(page).toHaveURL('/')
})

test.describe('errores del servidor (criterio 4)', () => {
  test.use(allowHttpErrors(NO_SESSION, { status: 409, url: /\/api\/v1\/auth\/register$/ }))

  test('correo ya registrado: mensaje en el campo de correo', async ({ page }) => {
    await page.goto('/')
    await fillRegister(page, { email: DEMO_ACCOUNT.email })
    await submitButton(page).click()
    const email = registerForm(page).getByLabel('Correo electrónico')
    await expect(email).toBeFocused()
    await expect(email).toHaveAccessibleDescription(/Ya existe una cuenta con ese correo/)
  })
})

test.describe('contraseña rechazada por la política de 0C-1', () => {
  test.use(allowHttpErrors(NO_SESSION, { status: 422, url: /\/api\/v1\/auth\/register$/ }))

  test('contraseña común: el error del servidor va en el campo de contraseña', async ({ page }) => {
    await page.goto('/')
    await fillRegister(page, { email: newEmail(), password: 'password123' })
    await submitButton(page).click()
    const password = registerForm(page).getByLabel(/^Contraseña/)
    await expect(password).toBeFocused()
    await expect(password).toHaveAccessibleDescription(/contraseña muy común/)
  })
})

test('"Crear mi tienda gratis" lleva al registro con el foco en el primer campo; "Ver cómo funciona", a beneficios', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('link', { name: 'Crear mi tienda gratis' }).click()
  await expect(registerForm(page).getByLabel('Tu nombre')).toBeFocused()
  await expect(registerForm(page).getByLabel('Tu nombre')).toBeInViewport()

  await page.evaluate(() => window.scrollTo(0, 0))
  await page.getByRole('link', { name: 'Ver cómo funciona' }).click()
  await expect(page.locator('#beneficios')).toBeFocused()
  await expect(page.getByRole('heading', { name: 'Pensado para tu negocio' })).toBeInViewport()
})

test('desde el login, "Crea tu tienda gratis" abre el registro listo para escribir', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('link', { name: 'Crea tu tienda gratis' }).click()
  await expect(page).toHaveURL('/#registro')
  await expect(registerForm(page).getByLabel('Tu nombre')).toBeFocused()
})

test('"¿Ya tienes cuenta? Inicia sesión" lleva al login (criterio 5)', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: '¿Ya tienes cuenta? Inicia sesión' }).click()
  await expect(page).toHaveURL('/login')
})

test('páginas legales de demostración (D-27): desde el footer y desde el registro, en otra pestaña (criterio 6)', async ({ page, context }) => {
  await page.goto('/')
  const footerLegal = page.getByRole('navigation', { name: 'Enlaces legales' })
  await footerLegal.getByRole('link', { name: 'Términos' }).click()
  await expect(page).toHaveURL('/terminos')
  await expect(page).toHaveTitle('Términos y condiciones · DigitalizaTuPyme')
  await expect(page.getByRole('heading', { level: 1, name: 'Términos y condiciones' })).toBeVisible()
  await expect(page.getByText('Texto de demostración: no fue revisado por un abogado')).toBeVisible()
  // Al cambiar de página se parte arriba, con el foco en el título.
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)

  await page.goto('/')
  await registerForm(page).getByLabel('Tu nombre').fill('Lo que ya escribí')
  const [privacy] = await Promise.all([
    context.waitForEvent('page'),
    registerForm(page).getByRole('link', { name: /Política de privacidad/ }).click(),
  ])
  await privacy.waitForLoadState()
  await expect(privacy).toHaveURL(/\/privacidad$/)
  await expect(privacy.getByRole('heading', { level: 1, name: 'Política de privacidad' })).toBeVisible()
  await expect(privacy.getByText('Texto de demostración: no fue revisado por un abogado')).toBeVisible()
  await expect(privacy.getByRole('heading', { level: 2, name: '5. Cookies' })).toBeVisible()
  await privacy.close()
  // La landing sigue con lo escrito.
  await expect(registerForm(page).getByLabel('Tu nombre')).toHaveValue('Lo que ya escribí')
})

const VIEWPORTS = [
  { name: '1920', width: 1920, height: 950 },
  { name: '1440', width: 1440, height: 780 },
  { name: '390', width: 390, height: 844 },
] as const

for (const viewport of VIEWPORTS) {
  test(`a ${viewport.width} px: axe, sin scroll horizontal y capturas (criterio 1)`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    const shot = async (screen: string) => {
      await waitForFonts(page)
      await expectAccessibleLayout(page)
      await page.screenshot({ path: `${CAPTURES}/${screen}-${viewport.name}.png`, fullPage: true })
    }

    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: 'Tu tienda en línea en 30 minutos' })).toBeVisible()
    await expect(page.locator('img[srcset]')).toHaveJSProperty('complete', true)
    await shot('landing')

    // Con errores visibles el formulario sigue siendo accesible.
    await registerForm(page).getByRole('checkbox', { name: /Acepto los Términos/ }).check()
    await submitButton(page).click()
    await expect(registerForm(page).getByLabel('Tu nombre')).toBeFocused()
    await expectAccessibleLayout(page)
    if (viewport.name === '390') await registerForm(page).screenshot({ path: `${CAPTURES}/registro-errores-390.png` })

    await page.goto('/terminos')
    await expect(page.getByRole('heading', { level: 1, name: 'Términos y condiciones' })).toBeVisible()
    await shot('terminos')
    await page.goto('/privacidad')
    await expect(page.getByRole('heading', { level: 1, name: 'Política de privacidad' })).toBeVisible()
    await shot('privacidad')
  })
}
