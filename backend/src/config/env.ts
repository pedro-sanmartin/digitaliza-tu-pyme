import { z } from 'zod'

/**
 * Configuración validada al arrancar (spec 0B-1, alcance 3).
 * Los mensajes nunca incluyen el valor de la variable, solo su nombre y el motivo.
 */

const MIN_SECRET_BYTES = 32

/** Marcadores de los valores de ejemplo de `.env.example`: en producción no se aceptan. */
const EXAMPLE_SECRET_MARKERS = ['cambiar-por', 'changeme', 'change-me', 'secret', 'example'] as const

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const

const MIN_BCRYPT_ROUNDS = 12
const DEFAULT_APP_ORIGIN = 'http://localhost:5173'

const DURATION = /^(\d+)(s|m|h|d)$/
const DURATION_UNITS = { s: 1, m: 60, h: 3_600, d: 86_400 } as const

/** Convierte `15m`, `7d`, `30s` o `12h` a segundos. */
export function parseDurationSeconds(value: string): number | undefined {
  const match = DURATION.exec(value)
  if (!match) return undefined
  const seconds = Number(match[1]) * DURATION_UNITS[match[2] as keyof typeof DURATION_UNITS]
  return seconds > 0 ? seconds : undefined
}

const duration = (fallback: string) =>
  z
    .string()
    .default(fallback)
    .transform((value, ctx) => {
      const seconds = parseDurationSeconds(value)
      if (seconds === undefined) {
        ctx.addIssue({ code: 'custom', message: 'debe tener el formato <número><s|m|h|d>, p. ej. 15m' })
        return z.NEVER
      }
      return seconds
    })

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
  /** Vida del access token y del refresh token, en segundos (`15m`, `7d`). */
  JWT_ACCESS_EXPIRATION: duration('15m'),
  JWT_REFRESH_EXPIRATION: duration('7d'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(MIN_BCRYPT_ROUNDS),
  CORS_ORIGIN: optionalString.pipe(z.url('debe ser una URL').optional()),
  /** Solo E2E: desactiva los límites por IP (todas las pruebas salen de la misma IP). Prohibido fuera de `test`. */
  RATE_LIMIT_DISABLED: z
    .enum(['true', 'false'], { error: 'debe ser true o false' })
    .default('false')
    .transform((value) => value === 'true'),
  /** Origen del frontend que puede usar los endpoints con cookie (CSRF, spec 0C-1 decisión 6.a). */
  APP_ORIGIN: optionalString.pipe(z.url('debe ser una URL').default(DEFAULT_APP_ORIGIN)),
  /** Cloudinary (D-05, spec 2A-1): las tres o ninguna. Sin ellas, las fotos de producto quedan desactivadas. */
  CLOUDINARY_CLOUD_NAME: optionalString.pipe(
    z.string().regex(/^[a-z0-9_-]{1,64}$/i, 'solo letras, números, guion o guion bajo').optional(),
  ),
  CLOUDINARY_API_KEY: optionalString,
  CLOUDINARY_API_SECRET: optionalString,
  /**
   * URL pública del backend, para el retorno de WebPay (spec 4B-1) y de Mercado Pago (4C-1). Por defecto `APP_ORIGIN`: en desarrollo
   * el retorno pasa por el proxy de Vite, y en producción por el rewrite de Vercel (deploy/README.md).
   */
  API_PUBLIC_URL: optionalString.pipe(z.url('debe ser una URL').optional()),
  /** WebPay Plus (spec 4B-1): solo el ambiente de integración de Transbank en esta etapa. */
  WEBPAY_ENV: optionalString.pipe(
    z.enum(['integration'], { error: 'solo se permite integration (ambiente de prueba de Transbank)' }).default('integration'),
  ),
  /** Vacías = credenciales públicas de integración que publica Transbank. */
  WEBPAY_COMMERCE_CODE: optionalString.pipe(z.string().regex(/^\d{12}$/, 'debe tener 12 dígitos').optional()),
  WEBPAY_API_KEY: optionalString,
  /**
   * Mercado Pago (spec 4C-1, D-03): solo tokens de prueba. Vacío = pasarela de demostración propia.
   */
  MERCADOPAGO_ACCESS_TOKEN: optionalString.pipe(
    z.string().regex(/^TEST-[\w-]{10,200}$/, 'solo se permite un access token de prueba (TEST-…)').optional(),
  ),
  /** Secreto de firma del webhook; vacío = el webhook no procesa avisos. */
  MERCADOPAGO_WEBHOOK_SECRET: optionalString,
  /** Sentry del backend (spec 5B-1); vacío = desactivado y sin cargar el SDK. */
  SENTRY_DSN: optionalString.pipe(z.url('debe ser una URL').optional()),
  /** Commit desplegado, lo define Railway; se usa como `release` de Sentry. */
  RAILWAY_GIT_COMMIT_SHA: optionalString,
})

/**
 * Reglas que dependen del entorno. Se evalúan aparte del esquema para informar todos los
 * problemas a la vez, aunque falten otras variables.
 */
function environmentIssues(source: NodeJS.ProcessEnv): string[] {
  const issues: string[] = []
  const rounds = Number(source.BCRYPT_ROUNDS)
  if (source.NODE_ENV !== 'test' && source.BCRYPT_ROUNDS && Number.isInteger(rounds) && rounds < MIN_BCRYPT_ROUNDS) {
    issues.push(`BCRYPT_ROUNDS: debe ser al menos ${MIN_BCRYPT_ROUNDS} (solo las pruebas pueden usar menos)`)
  }
  if (source.RATE_LIMIT_DISABLED === 'true' && source.NODE_ENV !== 'test') {
    issues.push('RATE_LIMIT_DISABLED: solo se permite con NODE_ENV=test')
  }
  const cloudinary = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'] as const
  const configured = cloudinary.filter((key) => source[key])
  if (configured.length > 0 && configured.length < cloudinary.length) {
    const missing = cloudinary.filter((key) => !source[key])
    issues.push(`${missing.join(', ')}: Cloudinary necesita las tres variables (o ninguna)`)
  }
  if (Boolean(source.WEBPAY_COMMERCE_CODE) !== Boolean(source.WEBPAY_API_KEY)) {
    issues.push('WEBPAY_COMMERCE_CODE, WEBPAY_API_KEY: WebPay necesita las dos variables (o ninguna)')
  }
  if (source.NODE_ENV !== 'production') return issues
  if (!source.APP_ORIGIN) issues.push('APP_ORIGIN: es obligatoria en producción')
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
  issues.push(...environmentIssues(source))
  if (!result.success || issues.length > 0) throw new EnvError(issues)
  return result.data
}
