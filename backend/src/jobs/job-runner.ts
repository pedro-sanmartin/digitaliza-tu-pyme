import type { Logger } from 'pino'
import type { PrismaClient } from '../generated/prisma/client.js'
import type { Clock } from '../shared/clock.js'

/**
 * Ejecución registrada de un job (spec 4A-1, decisión 2): una fila en `ejecuciones_job` al empezar
 * (`en_curso`) que se cierra con `ok` o `error`, las filas afectadas y el detalle técnico del error, más
 * un log de inicio y fin. Nunca guarda datos personales.
 */

export interface JobOutcome {
  affectedRows: number
  /** Errores parciales: la ejecución termina en `error` aunque haya avanzado. */
  errors?: string[]
}

export interface JobRunResult {
  id: string
  status: 'ok' | 'error'
  affectedRows: number
  detail: string | null
}

const MAX_DETAIL = 500

export async function runJob(
  deps: { db: PrismaClient; logger: Logger; clock: Clock },
  name: string,
  work: () => Promise<JobOutcome>,
): Promise<JobRunResult> {
  const { db, logger, clock } = deps
  const run = await db.jobRun.create({ data: { name, startedAt: clock() }, select: { id: true } })
  logger.info({ job: name, runId: run.id }, 'job iniciado')

  let status: JobRunResult['status'] = 'ok'
  let affectedRows = 0
  let detail: string | null = null
  try {
    const outcome = await work()
    affectedRows = outcome.affectedRows
    if (outcome.errors && outcome.errors.length > 0) {
      status = 'error'
      detail = outcome.errors.join(' | ')
    }
  } catch (error) {
    status = 'error'
    detail = error instanceof Error ? error.message : String(error)
  }
  if (detail !== null && detail.length > MAX_DETAIL) detail = `${detail.slice(0, MAX_DETAIL - 1)}…`

  // El fin nunca es anterior al inicio, aunque el reloj inyectado esté fijo.
  await db.jobRun.update({ where: { id: run.id }, data: { finishedAt: clock(), status, affectedRows, detail } })
  const log = { job: name, runId: run.id, status, affectedRows }
  if (status === 'ok') logger.info(log, 'job terminado')
  else logger.error({ ...log, detail }, 'job terminado con errores')
  return { id: run.id, status, affectedRows, detail }
}
