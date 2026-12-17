import { z } from 'zod'

/**
 * Configuración validada al arrancar (spec 0B-1, alcance 3).
 * Los mensajes nunca incluyen el valor de la variable, solo su nombre y el motivo.
 */

const MIN_SECRET_BYTES = 32

/** Marcadores de los valores de ejemplo de `.env.example`: en producción no se aceptan. */
const EXAMPLE_SECRET_MARKERS = ['cambiar-por', 'changeme', 'change-me', 'secret', 'example'] as const

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const

/** Las variables vacías (`FOO=`) se tratan como no definidas. */
const optionalString = z.preprocess((value) => (value === '' ? undefined : value), z.string().optional())

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  /** Saltos de proxy de confianza para `req.ip` (Railway = 1). */
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
  DATABASE_URL: z
    .string({ error: 'es obligatoria' })
    .regex(/^postgres(ql)?:\/\/\S+$/, 'debe ser una URL postgresql://'),
  JWT_SECRET: z.string({ error: 'es obligatoria' }).min(1, 'es obligatoria'),
  JWT_REFRESH_SECRET: z.string({ error: 'es obligatoria' }).min(1, 'es obligatoria'),
  CORS_ORIGIN: optionalString.pipe(z.url('debe ser una URL').optional()),
})

/**
 * Reglas extra de producción para los secretos JWT. Se evalúan aparte del esquema para
 * informar todos los problemas a la vez, aunque falten otras variables.
 */
function productionSecretIssues(source: NodeJS.ProcessEnv): string[] {
  if (source.NODE_ENV !== 'production') return []
  const issues: string[] = []
  for (const key of ['JWT_SECRET', 'JWT_REFRESH_SECRET'] as const) {
    const value = source[key]
    if (!value) continue // el esquema ya informa que es obligatoria
    if (Buffer.byteLength(value, 'utf8') < MIN_SECRET_BYTES) {
      issues.push(`${key}: debe medir al menos ${MIN_SECRET_BYTES} bytes`)
    } else if (EXAMPLE_SECRET_MARKERS.some((marker) => value.toLowerCase().includes(marker))) {
      issues.push(`${key}: no puede ser el valor de ejemplo`)
    }
  }
  if (source.JWT_SECRET && source.JWT_SECRET === source.JWT_REFRESH_SECRET) {
    issues.push('JWT_REFRESH_SECRET: debe ser distinto de JWT_SECRET')
  }
  return issues
}

export type Env = z.infer<typeof envSchema>

export class EnvError extends Error {
  readonly issues: readonly string[]

  constructor(issues: readonly string[]) {
    super(`Configuración inválida:\n${issues.map((issue) => `  - ${issue}`).join('\n')}`)
    this.name = 'EnvError'
    this.issues = issues
  }
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source)
  const issues = result.success
    ? []
    : result.error.issues.map((issue) => `${issue.path.join('.') || '(raíz)'}: ${issue.message}`)
  issues.push(...productionSecretIssues(source))
  if (!result.success || issues.length > 0) throw new EnvError(issues)
  return result.data
}
