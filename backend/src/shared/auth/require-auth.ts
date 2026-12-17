import type { Request, RequestHandler } from 'express'
import type { Clock } from '../clock.js'
import { HttpError, sendProblem } from '../http/problem.js'
import '../http/request-context.js'
import { verifyAccessToken, type AccessClaims, type Role } from './access-token.js'

export interface RequireAuthDeps {
  secret: string
  clock: Clock
  /** El usuario debe seguir existiendo y estar activo (una cuenta desactivada pierde el acceso). */
  isActiveUser: (userId: string) => Promise<boolean>
}

const BEARER = /^Bearer ([A-Za-z0-9._-]+)$/

/** Exige un access token válido (STACK §7: autenticado por defecto). 401 con `WWW-Authenticate`. */
export function requireAuth(deps: RequireAuthDeps): RequestHandler {
  return async (req, res, next) => {
    const match = BEARER.exec(req.get('authorization') ?? '')
    const claims = match?.[1] ? verifyAccessToken(match[1], deps.secret, deps.clock()) : null
    if (!claims || !(await deps.isActiveUser(claims.userId))) {
      res.set('www-authenticate', match ? 'Bearer error="invalid_token"' : 'Bearer')
      sendProblem(req, res, 401, { detail: 'Tu sesión expiró. Vuelve a iniciar sesión.' })
      return
    }
    req.auth = claims
    next()
  }
}

/** Exige uno de los roles indicados; se usa después de `requireAuth`. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req, res, next) => {
    if (req.auth && roles.includes(req.auth.role)) {
      next()
      return
    }
    sendProblem(req, res, 403, { detail: 'No tienes permiso para realizar esta acción.' })
  }
}

/** Claims del usuario autenticado en un handler protegido por `requireAuth`. */
export function authOf(req: Request): AccessClaims {
  if (!req.auth) throw new HttpError(401, 'Tu sesión expiró. Vuelve a iniciar sesión.')
  return req.auth
}
