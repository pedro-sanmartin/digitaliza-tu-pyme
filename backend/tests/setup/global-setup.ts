import { execSync } from 'node:child_process'
import pg from 'pg'
import { TEST_DATABASE_URL } from './test-database.js'

/**
 * Deja la BD de prueba vacía y aplica las migraciones con `prisma migrate deploy`
 * (criterio 1 de la spec 0B-1). Por seguridad solo actúa sobre bases cuyo nombre termina en `_test`.
 */
export default async function setup(): Promise<void> {
  const url = TEST_DATABASE_URL
  const database = new URL(url).pathname.slice(1)
  if (!database.endsWith('_test')) {
    throw new Error(`Las pruebas solo se ejecutan contra una BD *_test (recibido: ${database})`)
  }

  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    await client.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;')
  } finally {
    await client.end()
  }

  // Comando fijo, sin datos externos: execSync evita el aviso DEP0190 de shell + argumentos en Windows.
  execSync('npx prisma migrate deploy', { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' })
}
