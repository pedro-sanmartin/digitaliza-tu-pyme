import { execSync } from 'node:child_process'
import { resolve } from 'node:path'
import { API_ENV } from './api-server'

/** Antes de los E2E: migra la BD de prueba, deja listos los usuarios de cada escenario y siembra la demo (0E-1). */
export default function globalSetup(): void {
  const backend = resolve(import.meta.dirname, '../../backend')
  const env = { ...process.env, ...API_ENV }
  // Comandos fijos, sin datos externos (execSync evita el aviso DEP0190 de shell + argumentos).
  execSync('npx prisma migrate deploy', { cwd: backend, env, stdio: 'pipe' })
  execSync('npm run e2e:users', { cwd: backend, env, stdio: 'pipe' })
  execSync('npm run db:seed', { cwd: backend, env, stdio: 'pipe' })
}
