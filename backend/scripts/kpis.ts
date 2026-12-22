import { createPrisma } from '../src/shared/db/prisma.js'
import { computeKpis, formatKpis } from '../src/modules/pilot/kpis.js'

/**
 * Mide los KPIs del entregable (spec 5B-1): `npm run kpis` (todas las tiendas activas, sin la demo)
 * o `npm run kpis -- --piloto` (solo las 20 de ejemplo). Agrega `--json` para la salida en JSON.
 * Solo lee la BD.
 */

const args = new Set(process.argv.slice(2))
const url = process.env.DATABASE_URL
if (!url) {
  console.error('kpis: falta DATABASE_URL.')
  process.exit(1)
}

const prisma = createPrisma(url)
try {
  const report = await computeKpis(prisma, { now: new Date(), scope: args.has('--piloto') ? 'piloto' : 'todas' })
  const output = args.has('--json') ? JSON.stringify(report, null, 2) : formatKpis(report)
  process.stdout.write(`${output}\n`)
} catch (error) {
  console.error(`kpis: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
