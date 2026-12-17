// Lighthouse de la landing (spec 1A-1, decisión 5.a): mide el build de producción en modo móvil
// (la configuración por defecto de Lighthouse) y falla si no se cumplen las metas del entregable.
// Uso: `npm run lighthouse` (compila y mide). Solo local; no corre en la CI.
import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import lighthouse from 'lighthouse'

const ROOT = resolve(import.meta.dirname, '..')
const REPORTS = resolve(ROOT, '../docs/capturas/1A-1')
const PREVIEW_PORT = 4199
const DEBUG_PORT = 9229 + 100
const PAGES = [{ name: 'landing', path: '/' }]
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

const preview = spawn(
  process.execPath,
  [resolve(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PREVIEW_PORT), '--strictPort'],
  { cwd: ROOT, stdio: 'ignore' },
)
const browser = await chromium.launch({ args: [`--remote-debugging-port=${DEBUG_PORT}`] })

let failed = false
try {
  const base = `http://localhost:${PREVIEW_PORT}`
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
}

if (failed) process.exitCode = 1
else console.log(`\nMetas cumplidas. Informes en ${REPORTS}`)
