import { expect, test } from './fixtures'

// Spec 0A-1, regresión: las 7 rutas placeholder siguen respondiendo igual.
const ROUTES = [
  { path: '/', title: 'Landing' },
  { path: '/onboarding', title: 'Onboarding' },
  { path: '/dashboard', title: 'Dashboard' },
  { path: '/productos', title: 'Productos' },
  { path: '/inventario', title: 'Inventario' },
  { path: '/pedidos', title: 'Pedidos' },
  { path: '/reportes', title: 'Reportes' },
]

test.describe('rutas placeholder', () => {
  for (const route of ROUTES) {
    test(`${route.path} responde con su título`, async ({ page }) => {
      await page.goto(route.path)
      await expect(page.getByRole('heading', { level: 1 })).toContainText(route.title)
      await expect(page.getByText('Placeholder - Contenido pendiente')).toBeVisible()
      await expect(page).toHaveTitle('DigitalizaTuPyme')
    })
  }
})
