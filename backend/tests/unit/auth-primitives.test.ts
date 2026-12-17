import express from 'express'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { lockoutMinutes, lockRemainingSeconds } from '../../src/modules/auth/lockout.js'
import { passwordPolicyError } from '../../src/modules/auth/password-policy.js'
import { signAccessToken, verifyAccessToken } from '../../src/shared/auth/access-token.js'
import { readCookie } from '../../src/shared/auth/cookies.js'
import { generateRefreshToken, hashRefreshToken } from '../../src/shared/auth/refresh-token.js'
import { requireSameOrigin } from '../../src/shared/auth/same-origin.js'
import { correlationId } from '../../src/shared/middleware/correlation-id.js'

const SECRET = 'unit-test-access-secret-0123456789abcdef'
const USER_ID = '6f1c2b8e-4d3a-4f6b-9a7e-1c2d3e4f5a6b'
const NOW = new Date('2026-12-17T12:00:00Z')

describe('política de contraseña (decisión 5.a)', () => {
  it.each([
    ['corta1', 'Debe tener al menos 8 caracteres.'],
    ['ñ'.repeat(37), 'Es demasiado larga (máximo 72 bytes; las tildes y emojis ocupan más de uno).'],
    ['ana@pyme.cl', 'No puede ser igual a tu correo.'],
    ['ANA.ROSA', 'No puede ser igual a tu correo.'],
    ['12345678', 'Es una contraseña muy común. Elige otra menos predecible.'],
    ['Contraseña', 'Es una contraseña muy común. Elige otra menos predecible.'],
    ['ColoColo', 'Es una contraseña muy común. Elige otra menos predecible.'],
  ])('rechaza %s', (password, message) => {
    const email = password.includes('@') ? 'ana@pyme.cl' : 'ana.rosa@pyme.cl'
    expect(passwordPolicyError(password, email)).toBe(message)
  })

  it('acepta una frase sin exigir mayúsculas ni símbolos, y 72 bytes exactos', () => {
    expect(passwordPolicyError('pan amasado de la casa', 'ana@pyme.cl')).toBeNull()
    expect(passwordPolicyError('a'.repeat(72), 'ana@pyme.cl')).toBeNull()
    expect(passwordPolicyError('ñandú12', 'ana@pyme.cl')).toBe('Debe tener al menos 8 caracteres.')
  })
})

describe('bloqueo progresivo (decisión 3.a)', () => {
  it.each([
    [4, 0],
    [5, 1],
    [6, 5],
    [7, 15],
    [8, 30],
    [20, 30],
  ])('%i fallos → %i min', (failures, minutes) => {
    expect(lockoutMinutes(failures)).toBe(minutes)
  })

  it('calcula los segundos restantes', () => {
    expect(lockRemainingSeconds(null, NOW)).toBe(0)
    expect(lockRemainingSeconds(new Date(NOW.getTime() + 90_500), NOW)).toBe(91)
    expect(lockRemainingSeconds(new Date(NOW.getTime() - 1), NOW)).toBe(0)
  })
})

describe('access token', () => {
  const token = signAccessToken({ userId: USER_ID, role: 'admin_tienda' }, SECRET, 900, NOW)

  it('firma con HS256, emisor, audiencia y 15 min de vida', () => {
    const decoded = jwt.decode(token, { complete: true })
    expect(decoded?.header.alg).toBe('HS256')
    expect(decoded?.payload).toMatchObject({
      sub: USER_ID,
      role: 'admin_tienda',
      iss: 'digitalizatupyme',
      aud: 'digitalizatupyme-api',
      exp: Math.floor(NOW.getTime() / 1000) + 900,
    })
    expect(verifyAccessToken(token, SECRET, NOW)).toEqual({ userId: USER_ID, role: 'admin_tienda' })
  })

  it('rechaza un token vencido', () => {
    expect(verifyAccessToken(token, SECRET, new Date(NOW.getTime() + 901_000))).toBeNull()
  })

  it('rechaza otra firma, otra audiencia y alg none', () => {
    expect(verifyAccessToken(token, 'otro-secreto-de-al-menos-32-bytes-xx', NOW)).toBeNull()
    const otherAudience = jwt.sign({ role: 'admin_tienda' }, SECRET, { subject: USER_ID, issuer: 'digitalizatupyme', audience: 'otra' })
    expect(verifyAccessToken(otherAudience, SECRET, NOW)).toBeNull()
    const [header, payload] = token.split('.')
    const none = `${Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')}.${payload}.`
    expect(header).toBeDefined()
    expect(verifyAccessToken(none, SECRET, NOW)).toBeNull()
  })

  it('rechaza claims inválidas (rol desconocido)', () => {
    const forged = jwt.sign({ role: 'superadmin' }, SECRET, {
      subject: USER_ID,
      issuer: 'digitalizatupyme',
      audience: 'digitalizatupyme-api',
    })
    expect(verifyAccessToken(forged, SECRET, new Date())).toBeNull()
  })
})

describe('refresh token', () => {
  it('es aleatorio y se guarda como HMAC', () => {
    const token = generateRefreshToken()
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(generateRefreshToken()).not.toBe(token)
    const hash = hashRefreshToken(token, 'secreto-a')
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
    expect(hashRefreshToken(token, 'secreto-b')).not.toBe(hash)
  })
})

describe('cookies y mismo origen', () => {
  it('lee la cookie pedida', async () => {
    const app = express()
    app.get('/', (req, res) => {
      res.json({ value: readCookie(req, 'dtp_refresh') ?? null })
    })
    const res = await request(app).get('/').set('cookie', 'otra=1; dtp_refresh=abc-123; x=y')
    expect(res.body.value).toBe('abc-123')
    expect((await request(app).get('/')).body.value).toBeNull()
  })

  it('exige Origin del frontend o Sec-Fetch-Site same-origin (decisión 6.a)', async () => {
    const app = express()
    app.use(correlationId())
    app.post('/', requireSameOrigin('http://localhost:5173'), (_req, res) => {
      res.status(204).end()
    })
    expect((await request(app).post('/').set('origin', 'http://localhost:5173')).status).toBe(204)
    expect((await request(app).post('/').set('sec-fetch-site', 'same-origin')).status).toBe(204)
    expect((await request(app).post('/').set('origin', 'https://malicioso.example')).status).toBe(403)
    expect((await request(app).post('/').set('sec-fetch-site', 'cross-site')).status).toBe(403)
    expect((await request(app).post('/')).status).toBe(403)
  })
})
