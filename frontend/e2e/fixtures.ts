import { test as base, expect } from '@playwright/test'

/** Respuesta HTTP de error que una prueba espera a propósito (p. ej. 401 por contraseña incorrecta). */
export interface AllowedHttpError {
  status: number
  url: RegExp
}

/**
 * Guardia de consola (.cursorrules §10): toda prueba falla si el navegador registra
 * errores, warnings, excepciones no capturadas o respuestas HTTP >= 400.
 * Las respuestas de error que son el comportamiento correcto (spec 0C-2) se declaran por prueba
 * con `test.use({ allowedHttpErrors: [...] })`; Chrome también las anota en la consola
 * ("Failed to load resource"), y esas líneas se aceptan solo si coinciden con lo declarado.
 */
export const test = base.extend<{ allowedHttpErrors: AllowedHttpError[]; consoleGuard: undefined }>({
  allowedHttpErrors: [[], { option: true }],
  consoleGuard: [
    async ({ page, allowedHttpErrors }, use) => {
      const isAllowed = (status: number, url: string): boolean =>
        allowedHttpErrors.some((allowed) => allowed.status === status && allowed.url.test(url))

      const problems: string[] = []
      page.on('console', (message) => {
        if (message.type() !== 'error' && message.type() !== 'warning') return
        const failed = /Failed to load resource: the server responded with a status of (\d+)/.exec(message.text())
        if (failed && isAllowed(Number(failed[1]), message.location().url)) return
        problems.push(`[console.${message.type()}] ${message.text()}`)
      })
      page.on('pageerror', (error) => problems.push(`[pageerror] ${error.message}`))
      page.on('response', (response) => {
        if (response.status() >= 400 && !isAllowed(response.status(), response.url())) {
          problems.push(`[http ${response.status()}] ${response.url()}`)
        }
      })
      await use(undefined)
      expect(problems, 'La consola del navegador debe quedar limpia').toEqual([])
    },
    { auto: true },
  ],
})

/**
 * Para `test.use(allowHttpErrors(...))`. Playwright lee un arreglo de dos elementos como la tupla
 * `[valor, opciones]`, así que la lista se pasa siempre envuelta.
 */
export function allowHttpErrors(...errors: AllowedHttpError[]) {
  return { allowedHttpErrors: [errors, { scope: 'test' }] as [AllowedHttpError[], { scope: 'test' }] }
}

export { expect }
