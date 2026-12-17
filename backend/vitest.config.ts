import { defineConfig } from 'vitest/config'
import { TEST_DATABASE_URL } from './tests/setup/test-database.js'

/**
 * Las pruebas de integración usan una BD aparte (`digitalizatupyme_test`), nunca la de desarrollo.
 * `tests/setup/global-setup.ts` la deja migrada desde cero antes de correr.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/setup/global-setup.ts'],
    env: { NODE_ENV: 'test', DATABASE_URL: TEST_DATABASE_URL },
    // Los archivos de integración comparten la BD de prueba: se ejecutan de a uno.
    fileParallelism: false,
    testTimeout: 15_000,
    hookTimeout: 60_000,
  },
})
