import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../../src/app.js'
import { createPrisma } from '../../src/shared/db/prisma.js'
import { captureLogger, TEST_ACCESS_SECRET, testEnv } from '../helpers.js'

/**
 * Spec 5A-1, criterio 2: lo que las pruebas de cada módulo no cubren. Las cabeceras, CORS, el 413, el 500 sin
 * detalles, la cookie de refresh y el límite del login ya están en `app.test.ts` y `auth.test.ts`.
 */

const prisma = createPrisma(process.env.DATABASE_URL ?? '')
const app = createApp({ env: testEnv(), logger: captureLogger().logger, prisma, rateLimit: { windowMs: 60_000, limit: 100_000 } })
const PASSWORD = 'pan amasado de la casa'
const auth = (token: string) => ({ authorization: `Bearer ${token}` })

let token: string
let userId: string

beforeAll(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "pagos", "ejecuciones_job", "auditoria", "sesiones", "detalle_ventas", "ventas", "movimientos_inventario", "inventarios", "productos", "categorias", "suscripciones", "tickets_soporte", "encuestas_nps", "tiendas", "usuarios" RESTART IDENTITY CASCADE',
  )
  const register = await request(app)
    .post('/api/v1/auth/register')
    // `role` de más: la API lo rechaza o lo ignora, nunca crea un admin de plataforma.
    .send({ name: 'Rosa', email: 'rosa@seguridad.cl', password: PASSWORD, acceptPrivacy: true })
  token = register.body.accessToken as string
  userId = register.body.user.id as string
  await request(app).post('/api/v1/stores').set(auth(token)).send({ name: 'Panadería Segura', category: 'panaderia', whatsapp: '9 1234 5678' })
})

afterAll(async () => {
  await prisma.$disconnect()
})

describe('tokens de acceso (criterio 2)', () => {
  const sign = (payload: object, secret = TEST_ACCESS_SECRET, options: jwt.SignOptions = {}) =>
    jwt.sign(payload, secret, { subject: userId, issuer: 'digitalizatupyme', audience: 'digitalizatupyme-api', expiresIn: 900, ...options })

  it('rechaza un token firmado con otro secreto, vencido, sin firma ("alg: none") o de otra audiencia', async () => {
    const forged = [
      sign({ role: 'admin_tienda' }, 'otro-secreto-cualquiera-0123456789abcdef'),
      sign({ role: 'admin_tienda' }, TEST_ACCESS_SECRET, { expiresIn: -10 }),
      sign({ role: 'admin_tienda' }, TEST_ACCESS_SECRET, { audience: 'otra-api' }),
      `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(
        JSON.stringify({ sub: userId, role: 'admin_plataforma', iss: 'digitalizatupyme', aud: 'digitalizatupyme-api' }),
      ).toString('base64url')}.`,
      'no-es-un-token',
    ]
    for (const bad of forged) {
      expect((await request(app).get('/api/v1/auth/me').set(auth(bad))).status, bad.slice(0, 20)).toBe(401)
    }
  })

  it('un token válido que se cambia de rol a mano deja de servir', async () => {
    const [header, payload, signature] = token.split('.') as [string, string, string]
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString()) as Record<string, unknown>
    const tampered = `${header}.${Buffer.from(JSON.stringify({ ...claims, role: 'admin_plataforma' })).toString('base64url')}.${signature}`
    expect((await request(app).get('/api/v1/admin/nps').set(auth(tampered))).status).toBe(401)
  })
})

describe('asignación masiva y entradas maliciosas (criterio 2)', () => {
  it('el registro no acepta un rol ni otros campos de más', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Intruso', email: 'intruso@seguridad.cl', password: PASSWORD, acceptPrivacy: true, role: 'admin_plataforma' })
    if (res.status === 201) expect(res.body.user.role).toBe('admin_tienda')
    else expect(res.status).toBe(422)
    const created = await prisma.user.findUnique({ where: { email: 'intruso@seguridad.cl' } })
    if (created) expect(created.role).toBe('admin_tienda')
  })

  it('no se puede cambiar el plan, el slug ni la tienda de un producto por la API de edición', async () => {
    const store = await request(app).patch('/api/v1/stores/me').set(auth(token)).send({ name: 'Otra', planId: 2, slug: 'robada' })
    expect(store.status).toBe(422)
    const product = await request(app)
      .post('/api/v1/products')
      .set(auth(token))
      .send({ name: 'Pan', priceClp: 100, stock: 1, storeId: '00000000-0000-4000-8000-000000000000' })
    expect(product.status).toBe(422)
  })

  it('una búsqueda con SQL o HTML se trata como texto', async () => {
    for (const buscar of ["' OR 1=1 --", '"; DROP TABLE productos; --', '<script>alert(1)</script>']) {
      const res = await request(app).get('/api/v1/products').query({ buscar }).set(auth(token))
      expect(res.status, buscar).toBe(200)
      expect(res.body.items).toEqual([])
    }
    expect(await prisma.product.count()).toBe(0)
  })

  it('el HTML en un nombre se guarda y se devuelve como texto en JSON (el frontend no lo interpreta)', async () => {
    const res = await request(app)
      .post('/api/v1/products')
      .set(auth(token))
      .send({ name: '<img src=x onerror=alert(1)>', priceClp: 100, stock: 1 })
    expect(res.status).toBe(201)
    expect(res.headers['content-type']).toMatch(/^application\/json/)
    expect(res.body.product.name).toBe('<img src=x onerror=alert(1)>')
  })

  it('un id con formato inválido responde 422 o 404, nunca 500', async () => {
    for (const path of ['/api/v1/products/1%20OR%201=1', '/api/v1/orders/..%2F..%2Fetc', '/api/v1/categories/abc']) {
      const res = await request(app).get(path).set(auth(token))
      expect([404, 405, 422], path).toContain(res.status)
    }
  })
})

describe('secretos en el repositorio (criterio 2)', () => {
  const ROOT = resolve(import.meta.dirname, '../../..')
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean)

  it('no hay archivos .env versionados (solo .env.example)', () => {
    expect(tracked.filter((file) => /(^|\/)\.env(\.|$)/.test(file) && !file.endsWith('.env.example'))).toEqual([])
  })

  it('ningún archivo de texto versionado contiene claves privadas ni tokens reales', () => {
    const PATTERNS: [string, RegExp][] = [
      ['clave privada', /-----BEGIN (RSA |EC |OPENSSH |)PRIVATE KEY-----/],
      ['token de GitHub', /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
      ['clave de AWS', /\bAKIA[0-9A-Z]{16}\b/],
      ['token de producción de Mercado Pago', /\bAPP_USR-\d{6,}-\d{6}-[0-9a-f]{32}-\d+\b/],
      ['clave de Stripe', /\bsk_live_[A-Za-z0-9]{20,}\b/],
      ['URL de Cloudinary con secreto', /cloudinary:\/\/\d+:[A-Za-z0-9_-]{20,}@/],
      ['DSN de Sentry', /https:\/\/[0-9a-f]{32}@o\d+\.ingest\.sentry\.io/],
    ]
    const TEXT = /\.(ts|js|mjs|cjs|vue|json|md|yml|yaml|sql|prisma|html|css|txt|example|toml)$/
    const findings: string[] = []
    for (const file of tracked.filter((name) => TEXT.test(name) && !name.endsWith('package-lock.json'))) {
      const content = readFileSync(resolve(ROOT, file), 'utf8')
      for (const [label, pattern] of PATTERNS) if (pattern.test(content)) findings.push(`${file}: ${label}`)
    }
    expect(findings).toEqual([])
  })
})
