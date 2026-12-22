import type { Logger } from 'pino'
import type { PrismaClient } from '../generated/prisma/client.js'
import { DEFAULT_DEMO_PASSWORD, DEFAULT_SUPPORT_PASSWORD } from '../modules/demo/demo-data.js'
import { assertSeedAllowed, seedDemo, SeedRefusedError } from '../modules/demo/demo-seed.js'
import type { Clock } from '../shared/clock.js'
import { runJob, type JobRunResult } from './job-runner.js'

export const RESET_DEMO_JOB = 'restablecer-demo'

export interface ResetDemoEnv {
  NODE_ENV?: string
  DEMO_MODE?: string
  DEMO_PASSWORD?: string
  SUPPORT_PASSWORD?: string
}

/**
 * Contraseñas de la demo (spec 5B-2, alcance 1): en producción son obligatorias, para que el
 * restablecimiento nunca deje la contraseña documentada en la demo publicada. Fuera de producción
 * se usan las de desarrollo si faltan.
 */
export function resolveDemoPasswords(env: ResetDemoEnv): { password: string; supportPassword: string } {
  assertSeedAllowed(env)
  if (env.NODE_ENV === 'production' && (!env.DEMO_PASSWORD || !env.SUPPORT_PASSWORD)) {
    throw new SeedRefusedError('En producción el restablecimiento de la demo necesita DEMO_PASSWORD y SUPPORT_PASSWORD.')
  }
  return {
    password: env.DEMO_PASSWORD || DEFAULT_DEMO_PASSWORD,
    supportPassword: env.SUPPORT_PASSWORD || DEFAULT_SUPPORT_PASSWORD,
  }
}

/**
 * Job nocturno de la demo (spec 5B-2): vuelve a sembrar la Panadería Doña Rosa con fechas de hoy y
 * borra lo que cambiaron los visitantes. `seedDemo` solo toca la tienda demo, su usuaria y la cuenta de
 * soporte; las tiendas de ejemplo y las demás cuentas quedan igual. Si las variables no lo permiten,
 * la ejecución termina en `error` sin tocar datos. Las filas afectadas son los pedidos sembrados.
 */
export function resetDemo(deps: {
  db: PrismaClient
  logger: Logger
  clock: Clock
  env: ResetDemoEnv
  bcryptRounds: number
}): Promise<JobRunResult> {
  return runJob(deps, RESET_DEMO_JOB, async () => {
    const passwords = resolveDemoPasswords(deps.env)
    const summary = await seedDemo(deps.db, { ...passwords, bcryptRounds: deps.bcryptRounds, clock: deps.clock })
    deps.logger.info({ job: RESET_DEMO_JOB, products: summary.products, orders: summary.orders }, 'demo restablecida')
    return { affectedRows: summary.orders }
  })
}
