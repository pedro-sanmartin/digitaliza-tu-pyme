import { DEMO_ACCOUNT } from './api-server'
import { allowHttpErrors, expect, test } from './fixtures'
import { login, NO_SESSION } from './helpers'

/** Spec 0E-1, criterio 7: la cuenta demo sembrada entra a la app. */

test.use(allowHttpErrors(NO_SESSION))

test('la cuenta demo entra y el dashboard saluda a María; Mi cuenta muestra sus datos', async ({ page }) => {
  await page.goto('/login')
  await login(page, DEMO_ACCOUNT.email, DEMO_ACCOUNT.password)
  await expect(page).toHaveURL('/dashboard')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Hola, ${DEMO_ACCOUNT.name}`)

  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Mi cuenta' }).click()
  await expect(page.getByText(DEMO_ACCOUNT.email)).toBeVisible()
})
