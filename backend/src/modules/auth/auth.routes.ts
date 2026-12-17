import { Router, type Request, type RequestHandler } from 'express'
import { clearRefreshCookie, readCookie, REFRESH_COOKIE, setRefreshCookie } from '../../shared/auth/cookies.js'
import { authOf } from '../../shared/auth/require-auth.js'
import { requireSameOrigin } from '../../shared/auth/same-origin.js'
import { HttpError } from '../../shared/http/problem.js'
import { baseRateLimit, type RateLimitOptions } from '../../shared/middleware/security.js'
import { LoginBodySchema, RegisterBodySchema, type AuthResponse } from './auth.schemas.js'
import type { AuthService, IssuedSession, RequestMeta } from './auth.service.js'

/** Límites por IP de los endpoints de auth (spec 0C-1, alcance 10), además del límite base. */
export interface AuthRateLimits {
  register: RateLimitOptions
  login: RateLimitOptions
  refresh: RateLimitOptions
}

export const DEFAULT_AUTH_RATE_LIMITS: AuthRateLimits = {
  register: { windowMs: 60 * 60 * 1000, limit: 5 },
  login: { windowMs: 15 * 60 * 1000, limit: 10 },
  refresh: { windowMs: 15 * 60 * 1000, limit: 30 },
}

export interface AuthRouterDeps {
  service: AuthService
  requireAuth: RequestHandler
  appOrigin: string
  refreshTtlSeconds: number
  rateLimits?: AuthRateLimits
}

const meta = (req: Request): RequestMeta => ({
  ip: req.ip,
  userAgent: req.get('user-agent'),
  correlationId: req.correlationId,
})

const body = (session: IssuedSession): AuthResponse => ({
  accessToken: session.accessToken,
  expiresIn: session.expiresIn,
  user: session.user,
})

export function authRouter(deps: AuthRouterDeps): Router {
  const { service } = deps
  const limits = deps.rateLimits ?? DEFAULT_AUTH_RATE_LIMITS
  const sameOrigin = requireSameOrigin(deps.appOrigin)
  const router = Router()

  router.post('/register', baseRateLimit(limits.register), async (req, res) => {
    const input = RegisterBodySchema.parse(req.body)
    const session = await service.register(input, meta(req))
    setRefreshCookie(res, session.refreshToken, deps.refreshTtlSeconds)
    res.status(201).json(body(session))
  })

  router.post('/login', baseRateLimit(limits.login), async (req, res) => {
    const input = LoginBodySchema.parse(req.body)
    const session = await service.login(input, meta(req))
    setRefreshCookie(res, session.refreshToken, deps.refreshTtlSeconds)
    res.json(body(session))
  })

  router.post('/refresh', baseRateLimit(limits.refresh), sameOrigin, async (req, res) => {
    const token = readCookie(req, REFRESH_COOKIE)
    try {
      if (!token) throw new HttpError(401, 'Tu sesión expiró. Vuelve a iniciar sesión.')
      const session = await service.refresh(token, meta(req))
      setRefreshCookie(res, session.refreshToken, deps.refreshTtlSeconds)
      res.json(body(session))
    } catch (error) {
      if (error instanceof HttpError && error.status === 401) clearRefreshCookie(res)
      throw error
    }
  })

  router.post('/logout', sameOrigin, async (req, res) => {
    await service.logout(readCookie(req, REFRESH_COOKIE), meta(req))
    clearRefreshCookie(res)
    res.status(204).end()
  })

  router.get('/me', deps.requireAuth, async (req, res) => {
    res.json({ user: await service.me(authOf(req).userId) })
  })

  return router
}
