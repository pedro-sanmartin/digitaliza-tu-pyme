import bcrypt from 'bcrypt'
import type { Response } from 'supertest'
import request from 'supertest'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, type AppDeps } from '../../src/app.js'
import { requireRole } from '../../src/shared/auth/require-auth.js'
import { createPrisma } from '../../src/shared/db/prisma.js'
import { captureLogger, TEST_APP_ORIGIN, testEnv } from '../helpers.js'

/** Criterios 1–8 de la spec 0C-1 contra PostgreSQL real. */

const prisma = createPrisma(process.env.DATABASE_URL ?? '')
afterAll(async () => {
  await prisma.$disconnect()
})

/** Reloj controlable que parte en la hora real (las sesiones exigen expira_en > creado_en de la BD). */
let now = new Date()
const advance = (ms: number): void => {
  now = new Date(now.getTime() + ms)
}

beforeEach(async () => {
  now = new Date()
  await prisma.$executeRawUnsafe('TRUNCATE "auditoria", "sesiones", "tiendas", "usuarios" RESTART IDENTITY CASCADE')
})
afterEach(() => {
  vi.restoreAllMocks()
})

const PASSWORD = 'pan amasado de la casa'

function build(overrides: Partial<AppDeps> = {}) {
  const log = captureLogger()
  const app = createApp({
    env: testEnv(),
    logger: log.logger,
    prisma,
    clock: () => now,
    mountApiRoutes: (api, { requireAuth }) => {
      api.get('/test/soporte', requireAuth, requireRole('admin_plataforma'), (_req, res) => {
        res.json({ ok: true })
      })
    },
    ...overrides,
  })
  return { app, log }
}

const registerBody = (overrides: Record<string, unknown> = {}) => ({
  name: 'Rosa Pérez',
  email: 'Rosa@Panaderia.CL ',
  password: PASSWORD,
  acceptPrivacy: true,
  ...overrides,
})

function refreshCookie(res: Response): string | undefined {
  const header = res.headers['set-cookie'] as unknown as string[] | undefined
  return header?.find((cookie) => cookie.startsWith('dtp_refresh='))
}

/** Valor del refresh token de una respuesta (`dtp_refresh=<valor>; ...`). */
function refreshToken(res: Response): string {
  const cookie = refreshCookie(res)
  const value = cookie?.split(';')[0]?.split('=')[1]
  if (!value) throw new Error('La respuesta no trae la cookie de refresh')
  return value
}

const refresh = (app: Parameters<typeof request>[0], token?: string) => {
  const req = request(app).post('/api/v1/auth/refresh').set('origin', TEST_APP_ORIGIN)
  return token ? req.set('cookie', `dtp_refresh=${token}`) : req
}

const login = (app: Parameters<typeof request>[0], password = PASSWORD, email = 'rosa@panaderia.cl') =>
  request(app).post('/api/v1/auth/login').send({ email, password })

const auditActions = async (): Promise<string[]> =>
  (await prisma.auditLog.findMany({ orderBy: { createdAt: 'asc' } })).map((entry) => entry.action)

describe('registro (criterio 1, decisiones 1.a y 2.a)', () => {
  it('crea la cuenta con consentimiento, deja la sesión iniciada y la cookie segura', async () => {
    const { app } = build()
    const res = await request(app).post('/api/v1/auth/register').send(registerBody())
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      expiresIn: 900,
      user: { name: 'Rosa Pérez', email: 'rosa@panaderia.cl', role: 'admin_tienda' },
    })
    expect(Object.keys(res.body.user).sort()).toEqual(['email', 'id', 'name', 'role'])
    expect(refreshCookie(res)).toMatch(
      /^dtp_refresh=[A-Za-z0-9_-]{43}; Max-Age=604800; Path=\/api\/v1\/auth; Expires=.+; HttpOnly; Secure; SameSite=Strict$/,
    )

    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'rosa@panaderia.cl' } })
    expect(user.passwordHash).toMatch(/^\$2b\$04\$/)
    expect(await bcrypt.compare(PASSWORD, user.passwordHash)).toBe(true)
    expect(user).toMatchObject({ role: 'admin_tienda', privacyConsent: true, privacyConsentAt: now })
    expect(await auditActions()).toEqual(['auth.registro'])

    const me = await request(app).get('/api/v1/auth/me').set('authorization', `Bearer ${res.body.accessToken}`)
    expect(me.status).toBe(200)
    expect(me.body.user.id).toBe(user.id)
  })

  it('sin consentimiento y con contraseña débil responde 422 con todos los errores y no crea nada', async () => {
    const { app } = build()
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send(registerBody({ acceptPrivacy: false, password: '12345678', email: 'no-es-correo' }))
    expect(res.status).toBe(422)
    expect(res.body.errors.map((error: { path: string }) => error.path).sort()).toEqual(['acceptPrivacy', 'email', 'password'])
    expect(await prisma.user.count()).toBe(0)
  })

  it('nunca crea un admin_plataforma aunque se envíe el rol', async () => {
    const { app } = build()
    const res = await request(app).post('/api/v1/auth/register').send(registerBody({ role: 'admin_plataforma' }))
    expect(res.status).toBe(201)
    expect(res.body.user.role).toBe('admin_tienda')
  })

  it('correo ya registrado (con otras mayúsculas) responde 409', async () => {
    const { app } = build()
    await request(app).post('/api/v1/auth/register').send(registerBody())
    const res = await request(app).post('/api/v1/auth/register').send(registerBody({ email: 'ROSA@panaderia.cl' }))
    expect(res.status).toBe(409)
    expect(res.body.detail).toBe('Ya existe una cuenta con ese correo. Inicia sesión o usa otro correo.')
  })
})

describe('login (criterio 2)', () => {
  beforeEach(async () => {
    await request(build().app).post('/api/v1/auth/register').send(registerBody())
  })

  it('devuelve el access token y la cookie', async () => {
    const res = await login(build().app)
    expect(res.status).toBe(200)
    expect(res.body.accessToken).toEqual(expect.any(String))
    expect(refreshCookie(res)).toContain('HttpOnly; Secure; SameSite=Strict')
  })

  it('contraseña incorrecta y correo inexistente responden igual; el inexistente también ejecuta bcrypt', async () => {
    const { app } = build()
    const wrong = await login(app, 'otra contraseña')
    const compare = vi.spyOn(bcrypt, 'compare')
    const unknown = await login(app, PASSWORD, 'nadie@pyme.cl')
    expect(wrong.status).toBe(401)
    expect(unknown.status).toBe(401)
    expect(unknown.body.detail).toBe('Correo o contraseña incorrectos.')
    expect(unknown.body.detail).toBe(wrong.body.detail)
    expect(compare).toHaveBeenCalledTimes(1)
    expect(refreshCookie(wrong)).toBeUndefined()
  })

  it('una cuenta inactiva no puede entrar', async () => {
    await prisma.user.update({ where: { email: 'rosa@panaderia.cl' }, data: { active: false } })
    expect((await login(build().app)).status).toBe(401)
  })
})

describe('bloqueo progresivo (criterio 6, decisión 3.a)', () => {
  beforeEach(async () => {
    await request(build().app).post('/api/v1/auth/register').send(registerBody())
  })

  it('5 fallos bloquean 1 min (aun con la contraseña correcta); al vencer entra y reinicia el contador', async () => {
    const { app } = build()
    for (let attempt = 0; attempt < 5; attempt += 1) expect((await login(app, 'mala')).status).toBe(401)

    const locked = await login(app)
    expect(locked.status).toBe(429)
    expect(locked.headers['retry-after']).toBe('60')
    expect(locked.body.detail).toBe('Hiciste demasiados intentos. Intenta nuevamente en 1 minuto.')

    advance(61_000)
    expect((await login(app)).status).toBe(200)
    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'rosa@panaderia.cl' } })
    expect(user).toMatchObject({ failedLogins: 0, lockedUntil: null })
    expect(await auditActions()).toContain('auth.bloqueo')
  })

  it('el siguiente fallo tras el bloqueo sube a 5 min', async () => {
    const { app } = build()
    for (let attempt = 0; attempt < 5; attempt += 1) await login(app, 'mala')
    advance(61_000)
    expect((await login(app, 'mala')).status).toBe(401)
    const res = await login(app)
    expect(res.status).toBe(429)
    expect(res.headers['retry-after']).toBe('300')
  })
})

describe('refresh rotatorio (criterio 3)', () => {
  it('rota el token: el nuevo sirve y el anterior no', async () => {
    const { app } = build()
    const registered = await request(app).post('/api/v1/auth/register').send(registerBody())
    const first = refreshToken(registered)

    const rotated = await refresh(app, first)
    expect(rotated.status).toBe(200)
    const second = refreshToken(rotated)
    expect(second).not.toBe(first)
    expect(rotated.body.user.email).toBe('rosa@panaderia.cl')

    expect((await refresh(app, second)).status).toBe(200)
  })

  it('reutilizar un token rotado revoca todas las sesiones y queda auditado', async () => {
    const { app } = build()
    const registered = await request(app).post('/api/v1/auth/register').send(registerBody())
    const stolen = refreshToken(registered)
    const legit = refreshToken(await refresh(app, stolen))
    const otherDevice = refreshToken(await login(app))

    const reuse = await refresh(app, stolen)
    expect(reuse.status).toBe(401)
    expect(refreshCookie(reuse)).toMatch(/^dtp_refresh=; .*Expires=Thu, 01 Jan 1970/)

    expect((await refresh(app, legit)).status).toBe(401)
    expect((await refresh(app, otherDevice)).status).toBe(401)
    expect(await prisma.session.count({ where: { revokedAt: null } })).toBe(0)
    expect(await auditActions()).toContain('auth.reuso_refresh')
  })

  it('sin cookie, con un token desconocido o vencido responde 401', async () => {
    const { app } = build()
    expect((await refresh(app)).status).toBe(401)
    expect((await refresh(app, 'token-inventado')).status).toBe(401)

    const registered = await request(app).post('/api/v1/auth/register').send(registerBody())
    advance(7 * 24 * 60 * 60 * 1000 + 1_000)
    expect((await refresh(app, refreshToken(registered))).status).toBe(401)
  })

  it('sin Origin del frontend responde 403 (decisión 6.a, criterio 7)', async () => {
    const { app } = build()
    const token = refreshToken(await request(app).post('/api/v1/auth/register').send(registerBody()))
    const cross = await request(app)
      .post('/api/v1/auth/refresh')
      .set('origin', 'https://malicioso.example')
      .set('cookie', `dtp_refresh=${token}`)
    expect(cross.status).toBe(403)
    const noOrigin = await request(app).post('/api/v1/auth/refresh').set('cookie', `dtp_refresh=${token}`)
    expect(noOrigin.status).toBe(403)
    const fetchSite = await request(app)
      .post('/api/v1/auth/refresh')
      .set('sec-fetch-site', 'same-origin')
      .set('cookie', `dtp_refresh=${token}`)
    expect(fetchSite.status).toBe(200)
  })
})

describe('sesiones simultáneas (decisión 4.a)', () => {
  it('mantiene 5 activas; la más antigua se cierra sin disparar la detección de robo', async () => {
    const { app } = build()
    const tokens = [refreshToken(await request(app).post('/api/v1/auth/register').send(registerBody()))]
    for (let device = 0; device < 5; device += 1) {
      advance(1_000)
      tokens.push(refreshToken(await login(app)))
    }
    expect(await prisma.session.count({ where: { revokedAt: null } })).toBe(5)
    expect(await prisma.session.count({ where: { revokedReason: 'limite' } })).toBe(1)

    expect((await refresh(app, tokens[0])).status).toBe(401)
    expect((await refresh(app, tokens[5])).status).toBe(200)
    expect(await auditActions()).not.toContain('auth.reuso_refresh')
  })
})

describe('logout (criterio 4)', () => {
  it('revoca la sesión y borra la cookie; después el refresh no sirve', async () => {
    const { app } = build()
    const token = refreshToken(await request(app).post('/api/v1/auth/register').send(registerBody()))
    const res = await request(app).post('/api/v1/auth/logout').set('origin', TEST_APP_ORIGIN).set('cookie', `dtp_refresh=${token}`)
    expect(res.status).toBe(204)
    expect(refreshCookie(res)).toMatch(/^dtp_refresh=; Path=\/api\/v1\/auth; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=Strict$/)
    expect((await refresh(app, token)).status).toBe(401)
    expect(await auditActions()).toEqual(['auth.registro', 'auth.logout'])
  })

  it('sin cookie también responde 204; sin Origin, 403', async () => {
    const { app } = build()
    expect((await request(app).post('/api/v1/auth/logout').set('origin', TEST_APP_ORIGIN)).status).toBe(204)
    expect((await request(app).post('/api/v1/auth/logout')).status).toBe(403)
  })
})

describe('requireAuth y requireRole (criterio 5)', () => {
  it('sin token, vencido, manipulado o de usuario inactivo → 401 con WWW-Authenticate', async () => {
    const { app } = build()
    const noToken = await request(app).get('/api/v1/auth/me')
    expect(noToken.status).toBe(401)
    expect(noToken.headers['www-authenticate']).toBe('Bearer')

    const { accessToken } = (await request(app).post('/api/v1/auth/register').send(registerBody())).body as { accessToken: string }
    const me = (token: string) => request(app).get('/api/v1/auth/me').set('authorization', `Bearer ${token}`)

    const tampered = await me(`${accessToken.slice(0, -2)}xx`)
    expect(tampered.status).toBe(401)
    expect(tampered.headers['www-authenticate']).toBe('Bearer error="invalid_token"')

    await prisma.user.update({ where: { email: 'rosa@panaderia.cl' }, data: { active: false } })
    expect((await me(accessToken)).status).toBe(401)
    await prisma.user.update({ where: { email: 'rosa@panaderia.cl' }, data: { active: true } })
    expect((await me(accessToken)).status).toBe(200)

    advance(15 * 60 * 1000 + 1_000)
    expect((await me(accessToken)).status).toBe(401)
  })

  it('un rol que no corresponde → 403', async () => {
    const { app } = build()
    const { accessToken } = (await request(app).post('/api/v1/auth/register').send(registerBody())).body as { accessToken: string }
    const res = await request(app).get('/api/v1/test/soporte').set('authorization', `Bearer ${accessToken}`)
    expect(res.status).toBe(403)
  })
})

describe('límites por IP (criterio 6)', () => {
  it('login supera su límite → 429 con Retry-After', async () => {
    const { app } = build({
      authRateLimits: {
        register: { windowMs: 60_000, limit: 5 },
        login: { windowMs: 60_000, limit: 2 },
        refresh: { windowMs: 60_000, limit: 5 },
      },
    })
    await login(app)
    await login(app)
    const res = await login(app)
    expect(res.status).toBe(429)
    expect(res.headers['retry-after']).toEqual(expect.any(String))
    expect(res.headers['content-type']).toMatch(/^application\/problem\+json/)
  })
})

describe('sin secretos en respuestas, logs ni auditoría (criterio 8)', () => {
  it('no filtra contraseñas, tokens, cookies ni hashes', async () => {
    const { app, log } = build()
    const registered = await request(app).post('/api/v1/auth/register').send(registerBody())
    const token = refreshToken(registered)
    const rotated = await refresh(app, token)
    await login(app, 'contraseña equivocada')
    await refresh(app, token)

    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'rosa@panaderia.cl' } })
    const secrets = [PASSWORD, 'contraseña equivocada', token, refreshToken(rotated), registered.body.accessToken as string, user.passwordHash]
    const audit = JSON.stringify(await prisma.auditLog.findMany())
    const bodies = JSON.stringify([registered.body, rotated.body])
    for (const secret of secrets) {
      expect(log.raw()).not.toContain(secret)
      expect(audit).not.toContain(secret)
    }
    expect(bodies).not.toContain(user.passwordHash)
    expect(bodies).not.toContain(token)
  })
})
