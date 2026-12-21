import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.ts'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      // La caché de módulos en disco de Vitest 5 (activa por defecto) quedó desfasada y hacía fallar suites
      // enteras con "Cannot read properties of undefined (reading 'config')" (spec 1B-1). Se desactiva.
      fsModuleCache: false,
      include: ['src/**/*.test.ts'],
      restoreMocks: true,
      // `npm run coverage` (spec 5A-1): meta del entregable ≥ 75 % (líneas) en el frontend.
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,vue}'],
        exclude: ['src/**/*.test.ts', 'src/**/*.d.ts', 'src/shared/testing/**', 'src/main.ts', 'src/features/design-system/**'],
        reporter: ['text-summary', 'json-summary'],
        thresholds: { lines: 75 },
      },
    },
  }),
)
