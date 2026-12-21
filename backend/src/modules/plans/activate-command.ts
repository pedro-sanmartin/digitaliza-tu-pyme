import type { PrismaClient } from '../../generated/prisma/client.js'
import type { Clock } from '../../shared/clock.js'
import { HttpError } from '../../shared/http/problem.js'
import { PlansRepository } from './plans.repository.js'
import { MAX_TERM_MONTHS } from './plans.rules.js'
import { PlansService } from './plans.service.js'

/**
 * `npm run plan:activate -- <slug> <meses>` (spec 4A-1, decisión 1): el equipo activa el Plan
 * Emprendedor de una tienda (demo y piloto) mientras no hay pagos. Usa el servicio auditado.
 */

export const ACTIVATION_REASON = 'Activación manual del equipo'
export const USAGE = `Uso: npm run plan:activate -- <slug> <meses (1 a ${MAX_TERM_MONTHS})>`

export interface CommandResult {
  ok: boolean
  message: string
}

export async function activateCommand(deps: { db: PrismaClient; clock: Clock }, args: string[]): Promise<CommandResult> {
  const [slug, monthsText, ...rest] = args
  if (!slug || !monthsText || rest.length > 0) return { ok: false, message: USAGE }
  const months = /^\d+$/.test(monthsText) ? Number(monthsText) : Number.NaN
  if (!Number.isInteger(months) || months < 1 || months > MAX_TERM_MONTHS) {
    return { ok: false, message: `Los meses deben ser un número entero entre 1 y ${MAX_TERM_MONTHS}. ${USAGE}` }
  }
  const store = await new PlansRepository(deps.db).storeBySlug(slug)
  if (!store) return { ok: false, message: `No existe una tienda con el slug "${slug}".` }
  try {
    const result = await new PlansService(deps).activate({ storeId: store.id, months, reason: ACTIVATION_REASON })
    const verb = result.extended ? 'renovado' : 'activado'
    return { ok: true, message: `${result.planName} ${verb} para "${slug}": vigente hasta el ${result.lastDay} (hora de Chile).` }
  } catch (error) {
    if (error instanceof HttpError) return { ok: false, message: error.message }
    throw error
  }
}
