// Peso de la carga inicial del build (spec 5A-1, criterio 4): JS y CSS que index.html pide al abrir
// (scripts, hojas de estilo y modulepreload), comprimidos con gzip. Meta: menos de 200 KB.
// Uso: `npm run bundle:size` (compila y mide). Las pantallas se cargan aparte, bajo demanda.
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

const DIST = resolve(import.meta.dirname, '../dist')
const GOAL_KB = 200

const html = await readFile(resolve(DIST, 'index.html'), 'utf8')
const assets = new Set()
for (const [, url] of html.matchAll(/<script[^>]+src="([^"]+)"/g)) assets.add(url)
for (const [tag, url] of html.matchAll(/<link[^>]+href="([^"]+)"[^>]*>/g)) {
  if (/rel="(stylesheet|modulepreload)"/.test(tag)) assets.add(url)
}

const kb = (bytes) => (bytes / 1024).toFixed(1)
let total = 0
console.log('Carga inicial (gzip):')
for (const url of assets) {
  const content = await readFile(resolve(DIST, `.${url}`))
  const size = gzipSync(content, { level: 9 }).length
  total += size
  console.log(`  ${url}: ${kb(size)} KB (sin comprimir ${kb(content.length)} KB)`)
}
console.log(`Total: ${kb(total)} KB · meta < ${GOAL_KB} KB`)
if (total / 1024 >= GOAL_KB) {
  console.error(`✗ La carga inicial supera ${GOAL_KB} KB`)
  process.exitCode = 1
}
