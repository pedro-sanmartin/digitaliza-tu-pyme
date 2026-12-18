// Verifica .cursorrules §4 y el criterio 3 de la spec 0A-1: fuera de main.css no hay colores sueltos
// (#hex, rgb()/hsl(), estilos inline de color ni clases de la paleta por defecto de Tailwind).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../src/', import.meta.url))
const scanned = ['shared', 'features', 'views', 'App.vue']
// Datos de las tiendas, no estilos de la app: las paletas que elige cada emprendedor (spec 1B-2, decisión 3).
const dataFiles = new Set(['features/onboarding/data/palettes.ts'])
const palette =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black'
const prefixes = 'bg|text|border|ring|outline|fill|stroke|from|via|to|shadow|divide|placeholder|accent|caret|decoration'

const checks = [
  { name: 'color hex', regex: /#[0-9a-fA-F]{3,8}\b/g },
  { name: 'rgb()/hsl()', regex: /\b(?:rgba?|hsla?)\(/g },
  { name: 'clase de paleta de Tailwind', regex: new RegExp(`\\b(?:${prefixes})-(?:${palette})(?:-\\d{2,3})?\\b`, 'g') },
]

function walk(path) {
  if (statSync(path).isDirectory()) return readdirSync(path).flatMap((entry) => walk(join(path, entry)))
  return /\.(vue|ts)$/.test(path) ? [path] : []
}

const findings = []
for (const entry of scanned) {
  for (const file of walk(join(root, entry))) {
    if (dataFiles.has(relative(root, file).replaceAll('\\', '/'))) continue
    const lines = readFileSync(file, 'utf8').split('\n')
    lines.forEach((line, index) => {
      for (const check of checks) {
        for (const match of line.matchAll(check.regex)) {
          findings.push(`${relative(root, file)}:${index + 1}  ${check.name}: ${match[0]}`)
        }
      }
    })
  }
}

if (findings.length > 0) {
  console.error(`Colores fuera de los tokens (usa las clases de @theme en src/assets/main.css):\n${findings.join('\n')}`)
  process.exitCode = 1
} else {
  console.log('check-tokens: 0 colores sueltos en src/shared, src/features, src/views y App.vue')
}
