import { resolve } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import type { Page, Route } from '@playwright/test'
import { E2E_PASSWORD, e2eUser } from './api-server'
import { allowHttpErrors, expect, test, type AllowedHttpError } from './fixtures'

/** Spec 0C-2 contra la API real: login, sesión, guardias, cierre de sesión y accesibilidad. */

const CAPTURES = resolve(import.meta.dirname, '../../docs/capturas/0C-2')

// Sin sesión, la app intenta recuperar la sesión con la cookie: ese 401 es el estado correcto.
const NO_SESSION: AllowedHttpError = { status: 401, url: /\/api\/v1\/auth\/refresh$/ }
const BAD_LOGIN: AllowedHttpError = { status: 401, url: /\/api\/v1\/auth\/login$/ }

async function login(page: Page, email: string, password = E2E_PASSWORD): Promise<void> {
  await page.getByLabel('Correo').fill(email)
  await page.getByLabel(/^Contraseña/).fill(password)
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
}

// El logotipo queda fuera del análisis de contraste: WCAG 1.4.3 exime el texto que forma parte de un
// logotipo o marca, y axe no puede distinguirlo. El resto de la página se analiza completo.
function axe(page: Page): AxeBuilder {
  return new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('[role="img"][aria-label="DigitalizaTuPyme"]')
}

function describeViolation(violation: { id: string; impact?: string | null; nodes: { target: unknown[] }[] }): string {
  return `${violation.id} (${violation.impact}): ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`
}

async function waitForFonts(page: Page): Promise<void> {
  await page.waitForFunction(async () => {
    await document.fonts.ready
    return document.fonts.status === 'loaded'
  })
}

test.describe('login (criterios 1, 3, 7)', () => {
  test.use(allowHttpErrors(NO_SESSION))

  test('entra al dashboard, no guarda el token en el navegador y la sesión sobrevive a la recarga', async ({ page }) => {
    const user = e2eUser('login')
    await page.goto('/login')
    await login(page, user.email)

    await expect(page).toHaveURL('/dashboard')
    await expect(page.getByText(`Hola, ${user.name}`)).toBeVisible()

    const storage = await page.evaluate(() => ({
      local: localStorage.length,
      session: sessionStorage.length,
      cookie: document.cookie,
    }))
    expect(storage).toEqual({ local: 0, session: 0, cookie: '' })
    const cookie = (await page.context().cookies()).find((entry) => entry.name === 'dtp_refresh')
    expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Strict', path: '/api/v1/auth' })

    await page.reload()
    await expect(page).toHaveURL('/dashboard')
    await expect(page.getByText(`Hola, ${user.name}`)).toBeVisible()
  })

  test('con sesión, /login lleva directo al dashboard', async ({ page }) => {
    await page.goto('/login')
    await login(page, e2eUser('sesion').email)
    await expect(page).toHaveURL('/dashboard')
    await page.goto('/login')
    await expect(page).toHaveURL('/dashboard')
  })
})

test.describe('errores de login (criterios 1 y 2)', () => {
  test.use(allowHttpErrors(NO_SESSION, BAD_LOGIN, { status: 429, url: /\/api\/v1\/auth\/login$/ }))

  test('contraseña incorrecta: mensaje claro y conserva el correo', async ({ page }) => {
    await page.goto('/login')
    await login(page, e2eUser('login').email, 'no es la contraseña')
    await expect(page.getByRole('alert')).toHaveText('Correo o contraseña incorrectos.')
    await expect(page.getByLabel('Correo')).toHaveValue(e2eUser('login').email)
    await expect(page.getByLabel(/^Contraseña/)).toHaveValue('')
    await expect(page).toHaveURL('/login')
  })

  test('tras 5 intentos fallidos muestra el bloqueo con los minutos de la API', async ({ page }) => {
    await page.goto('/login')
    const email = e2eUser('bloqueo').email
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      await login(page, email, `mala-${attempt}`)
      await expect(page.getByRole('alert')).toHaveText('Correo o contraseña incorrectos.')
    }
    await login(page, email)
    await expect(page.getByRole('alert')).toHaveText('Hiciste demasiados intentos. Intenta nuevamente en 1 minuto.')
    await expect(page).toHaveURL('/login')
  })
})

test.describe('guardias y sesión (criterios 3, 4, 5)', () => {
  test.use(allowHttpErrors(NO_SESSION))

  test('ruta privada sin sesión → login → vuelve a la ruta pedida', async ({ page }) => {
    await page.goto('/pedidos?estado=nuevo')
    await expect(page).toHaveURL(/\/login\?/)
    expect(new URL(page.url()).searchParams.get('redirect')).toBe('/pedidos?estado=nuevo')
    await login(page, e2eUser('redirect').email)
    await expect(page).toHaveURL('/pedidos?estado=nuevo')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('PedidosView')
  })

  test('cerrar sesión limpia todo: recargar una ruta privada vuelve al login', async ({ page }) => {
    await page.goto('/login')
    await login(page, e2eUser('logout').email)
    await expect(page).toHaveURL('/dashboard')

    await page.getByRole('button', { name: 'Cerrar sesión' }).click()
    await expect(page).toHaveURL('/login')
    expect((await page.context().cookies()).some((cookie) => cookie.name === 'dtp_refresh')).toBe(false)

    await page.goto('/dashboard')
    await expect(page).toHaveURL('/login?redirect=/dashboard')
  })
})

test.describe('access token vencido (criterio 4 y decisión 3.a)', () => {
  test.use(allowHttpErrors(NO_SESSION, { status: 401, url: /\/api\/v1\/auth\/me$/ }))

  test('un 401 en una consulta renueva la sesión una sola vez y reintenta', async ({ page }) => {
    const user = e2eUser('refresh')
    await page.goto('/login')
    await login(page, user.email)
    await expect(page.getByText(`Hola, ${user.name}`)).toBeVisible()

    // La próxima consulta a /auth/me responde 401, como si el access token hubiera vencido.
    let expiredOnce = false
    await page.route('**/api/v1/auth/me', async (route) => {
      if (expiredOnce) return route.continue()
      expiredOnce = true
      return route.fulfill({
        status: 401,
        contentType: 'application/problem+json',
        body: JSON.stringify({ type: 'about:blank', title: 'No autenticado', status: 401, detail: 'Tu sesión expiró.' }),
      })
    })
    const refreshes: string[] = []
    page.on('request', (request) => {
      if (request.url().endsWith('/api/v1/auth/refresh')) refreshes.push(request.url())
    })

    await page.reload()
    await expect(page.getByText(`Hola, ${user.name}`)).toBeVisible()
    await expect(page).toHaveURL('/dashboard')
    // 1 al cargar (recuperar la sesión) + 1 por el 401 de /auth/me; la sesión sigue viva (sin reutilización).
    expect(refreshes).toHaveLength(2)
  })

  test('si la sesión no se puede renovar en uso, vuelve al login con aviso y redirect', async ({ page }) => {
    await page.clock.install()
    // Navegación interna (sin recargar): landing → login → dashboard.
    await page.goto('/')
    await page.getByRole('link', { name: 'Iniciar sesión' }).click()
    await login(page, e2eUser('sesion').email)
    await expect(page).toHaveURL('/dashboard')
    await expect(page.getByText(`Hola, ${e2eUser('sesion').name}`)).toBeVisible()

    // Desde ahora el access token "venció" y la renovación también falla.
    const expired = (route: Route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/problem+json',
        body: JSON.stringify({ type: 'about:blank', title: 'No autenticado', status: 401, detail: 'Tu sesión expiró.' }),
      })
    await page.route('**/api/v1/auth/me', expired)
    await page.route('**/api/v1/auth/refresh', expired)

    // Pasa el tiempo: al volver al dashboard la consulta está vencida y se repite en la misma app.
    await page.clock.fastForward('01:00')
    await page.goBack()
    await expect(page).toHaveURL('/')
    await page.goForward()

    await expect(page).toHaveURL(/\/login\?/)
    const params = new URL(page.url()).searchParams
    expect(params.get('redirect')).toBe('/dashboard')
    expect(params.get('expired')).toBe('1')
    await expect(page.getByRole('status')).toHaveText('Tu sesión expiró. Vuelve a iniciar sesión.')
  })
})

test.describe('accesibilidad y diseño de /login (criterio 8)', () => {
  test.use(allowHttpErrors(NO_SESSION, BAD_LOGIN))

  const VIEWPORTS = [
    { name: '1920', width: 1920, height: 950 },
    { name: '1440', width: 1440, height: 780 },
    { name: '390', width: 390, height: 844 },
  ] as const

  for (const viewport of VIEWPORTS) {
    test(`a ${viewport.width} px: axe, sin scroll horizontal y captura`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height })
      await page.goto('/login')
      await expect(page.getByRole('heading', { level: 1, name: 'Inicia sesión' })).toBeVisible()
      await waitForFonts(page)

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow).toBeLessThanOrEqual(0)

      const results = await axe(page).analyze()
      expect(results.violations.map(describeViolation)).toEqual([])

      await page.screenshot({ path: `${CAPTURES}/login-${viewport.name}.png`, fullPage: true })
    })
  }

  test('estado de error: axe y captura en móvil', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/login')
    await login(page, e2eUser('login').email, 'no es la contraseña')
    await expect(page.getByRole('alert')).toBeVisible()
    await waitForFonts(page)
    const results = await axe(page).analyze()
    expect(results.violations.map(describeViolation)).toEqual([])
    await page.screenshot({ path: `${CAPTURES}/login-error-390.png`, fullPage: true })
  })

  test('teclado: orden lógico y Enter envía el formulario', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: 'Inicia sesión' })).toBeVisible()
    await page.getByLabel('Correo').focus()
    await page.keyboard.press('Tab')
    await expect(page.getByLabel(/^Contraseña/)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByLabel('Mostrar contraseña')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeFocused()

    await page.getByLabel('Correo').fill('')
    await page.getByLabel('Correo').press('Enter')
    await expect(page.getByText('Ingresa tu correo.')).toBeVisible()
    await expect(page.getByLabel('Correo')).toBeFocused()
  })
})
