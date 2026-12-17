import { test as base, expect } from '@playwright/test'

/**
 * Guardia de consola (.cursorrules §10): toda prueba falla si el navegador registra
 * errores, warnings, excepciones no capturadas o respuestas HTTP >= 400.
 */
export const test = base.extend<{ consoleGuard: undefined }>({
  consoleGuard: [
    async ({ page }, use) => {
      const problems: string[] = []
      page.on('console', (message) => {
        if (message.type() === 'error' || message.type() === 'warning') {
          problems.push(`[console.${message.type()}] ${message.text()}`)
        }
      })
      page.on('pageerror', (error) => problems.push(`[pageerror] ${error.message}`))
      page.on('response', (response) => {
        if (response.status() >= 400) problems.push(`[http ${response.status()}] ${response.url()}`)
      })
      await use(undefined)
      expect(problems, 'La consola del navegador debe quedar limpia').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
