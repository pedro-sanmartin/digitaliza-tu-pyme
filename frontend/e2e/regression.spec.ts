import { allowHttpErrors, expect, test } from './fixtures'

// Regresión de 0A-1, ajustada en 0C-2: la landing sigue pública y las pantallas privadas
// ahora exigen sesión (decisión 4.a): sin sesión llevan al login con el redirect.
const PRIVATE_ROUTES = ['/onboarding', '/dashboard', '/productos', '/inventario', '/pedidos', '/reportes']

// Sin sesión, /login y las rutas privadas intentan recuperarla con la cookie: ese 401 es lo correcto.
test.use(allowHttpErrors({ status: 401, url: /\/api\/v1\/auth\/refresh$/ }))

// Ajustada en 1A-1: la landing ya no es un placeholder.
test('/ responde con su título y el acceso al login', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tu tienda en línea en 30 minutos')
  await expect(page).toHaveTitle('Tu tienda en línea en 30 minutos · DigitalizaTuPyme')
  await page.getByRole('banner').getByRole('link', { name: 'Iniciar sesión' }).click()
  await expect(page).toHaveURL('/login')
})

for (const path of PRIVATE_ROUTES) {
  test(`${path} sin sesión lleva al login con redirect`, async ({ page }) => {
    await page.goto(path)
    await expect(page).toHaveURL(`/login?redirect=${path}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Inicia sesión' })).toBeVisible()
  })
}
