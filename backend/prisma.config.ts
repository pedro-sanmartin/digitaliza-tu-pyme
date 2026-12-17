import { existsSync } from 'node:fs'
import { defineConfig } from 'prisma/config'

// Prisma 7 no carga .env por sí solo: se usa el cargador nativo de Node 24 (sin dependencia dotenv).
// En CI y Railway DATABASE_URL viene del entorno y no hay archivo .env.
if (existsSync('.env')) process.loadEnvFile('.env')

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? '' },
})
