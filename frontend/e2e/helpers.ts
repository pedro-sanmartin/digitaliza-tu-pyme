import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'
import { E2E_PASSWORD } from './api-server'
import type { AllowedHttpError } from './fixtures'

/** Ayudas compartidas por las pruebas E2E (0C-2 en adelante). */

// Sin sesión, la app intenta recuperar la sesión con la cookie: ese 401 es el estado correcto.
export const NO_SESSION: AllowedHttpError = { status: 401, url: /\/api\/v1\/auth\/refresh$/ }
export const BAD_LOGIN: AllowedHttpError = { status: 401, url: /\/api\/v1\/auth\/login$/ }
// Cuenta sin tienda: `GET /stores/me` responde 404 y la app muestra el paso 1 (decisión 1 de 1B-1, spec 1B-2).
export const NO_STORE: AllowedHttpError = { status: 404, url: /\/api\/v1\/stores\/me$/ }

export async function login(page: Page, email: string, password = E2E_PASSWORD): Promise<void> {
  await page.getByLabel('Correo').fill(email)
  await page.getByLabel(/^Contraseña/).fill(password)
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
}

// El logotipo queda fuera del análisis de contraste: WCAG 1.4.3 exime el texto que forma parte de un
// logotipo o marca, y axe no puede distinguirlo. El resto de la página se analiza completo.
export function axe(page: Page): AxeBuilder {
  return new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('[role="img"][aria-label="DigitalizaTuPyme"]')
}

export function describeViolation(violation: { id: string; impact?: string | null; nodes: { target: unknown[] }[] }): string {
  return `${violation.id} (${violation.impact}): ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`
}

export async function waitForFonts(page: Page): Promise<void> {
  await page.waitForFunction(async () => {
    await document.fonts.ready
    return document.fonts.status === 'loaded'
  })
}

/** axe sin violaciones y sin scroll horizontal de página. */
export async function expectAccessibleLayout(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, 'sin scroll horizontal').toBeLessThanOrEqual(0)
  const results = await axe(page).analyze()
  expect(results.violations.map(describeViolation)).toEqual([])
}
