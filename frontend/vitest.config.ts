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
    },
  }),
)
