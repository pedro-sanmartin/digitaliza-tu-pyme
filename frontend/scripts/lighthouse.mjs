// Lighthouse del build de producción en modo móvil (la configuración por defecto de Lighthouse).
// Spec 1A-1 (landing) y 5A-1 (login y vitrina de la demo): falla si no se cumplen las metas.
// La vitrina necesita la API: el script levanta una propia en otro puerto contra la BD de prueba de los E2E
// (migrada y con la demo sembrada), sin tocar los servidores de desarrollo.
// Uso: `npm run lighthouse` (compila y mide). Solo local; no corre en la CI.
import { execSync, spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import lighthouse from 'lighthouse'
import { API_ENV } from '../e2e/api-server.ts'

const ROOT = resolve(import.meta.dirname, '..')
const BACKEND = resolve(ROOT, '../backend')
const REPORTS = resolve(ROOT, '../docs/capturas/5A-1')
const PREVIEW_PORT = 4199
const API_PORT = 3299
const DEBUG_PORT = 9229 + 100
const PAGES = [
  { name: 'landing', path: '/' },
  { name: 'login', path: '/login' },
  { name: 'vitrina', path: '/t/panaderia-dona-rosa' },
]
// Metas (LINEAR_ESTRUCTURA [1A-1]): rendimiento > 90 y accesibilidad > 95.
const GOALS = { performance: 90, accessibility: 95 }

async function waitFor(url, timeoutMs = 30_000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {
      // Todavía no responde.
    }
    await new Promise((done) => setTimeout(done, 300))
  }
  throw new Error(`No respondió ${url} en ${timeoutMs / 1000} s`)
}

const apiEnv = { ...process.env, ...API_ENV, PORT: String(API_PORT), APP_ORIGIN: `http://localhost:${PREVIEW_PORT}` }
// Comandos fijos, sin datos externos (igual que el global-setup de los E2E).
execSync('npx prisma migrate deploy', { cwd: BACKEND, env: apiEnv, stdio: 'pipe' })
execSync('npm run db:seed', { cwd: BACKEND, env: apiEnv, stdio: 'pipe' })
const api = spawn(process.execPath, [resolve(BACKEND, 'node_modules/tsx/dist/cli.mjs'), 'src/server.ts'], {
  cwd: BACKEND,
  env: apiEnv,
  stdio: 'ignore',
})
const preview = spawn(
  process.execPath,
  [resolve(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PREVIEW_PORT), '--strictPort'],
  { cwd: ROOT, env: { ...process.env, API_PROXY_TARGET: `http://localhost:${API_PORT}` }, stdio: 'ignore' },
)
const browser = await chromium.launch({ args: [`--remote-debugging-port=${DEBUG_PORT}`] })

let failed = false
try {
  const base = `http://localhost:${PREVIEW_PORT}`
  await waitFor(`http://localhost:${API_PORT}/health/ready`)
  await waitFor(base)
  await mkdir(REPORTS, { recursive: true })
  for (const page of PAGES) {
    const result = await lighthouse(`${base}${page.path}`, {
      port: DEBUG_PORT,
      output: 'html',
      logLevel: 'error',
      onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
    })
    if (!result) throw new Error(`Lighthouse no devolvió resultados para ${page.path}`)
    await writeFile(resolve(REPORTS, `lighthouse-${page.name}-movil.html`), result.report)

    const { categories, audits } = result.lhr
    const score = (id) => Math.round((categories[id]?.score ?? 0) * 100)
    console.log(`\n${page.name} (${page.path}) · móvil`)
    for (const id of Object.keys(categories)) console.log(`  ${categories[id].title}: ${score(id)}`)
    for (const id of ['first-contentful-paint', 'largest-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift']) {
      console.log(`  ${audits[id].title}: ${audits[id].displayValue}`)
    }
    // Auditorías que restan puntos (fuera de rendimiento, que se resume arriba).
    for (const id of ['accessibility', 'best-practices', 'seo']) {
      const failing = categories[id].auditRefs
        .filter((ref) => ref.weight > 0 && audits[ref.id].score !== null && audits[ref.id].score < 1)
        .map((ref) => ref.id)
      if (failing.length) console.log(`  · ${categories[id].title} resta por: ${failing.join(', ')}`)
    }
    for (const [id, goal] of Object.entries(GOALS)) {
      if (score(id) <= goal) {
        failed = true
        console.error(`  ✗ ${categories[id].title} ${score(id)} no supera ${goal}`)
      }
    }
  }
} finally {
  await browser.close()
  preview.kill()
  api.kill()
}

if (failed) process.exitCode = 1
else console.log(`\nMetas cumplidas. Informes en ${REPORTS}`)
