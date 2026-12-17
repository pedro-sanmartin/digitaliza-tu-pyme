import jwt from 'jsonwebtoken'
import { z } from 'zod'

/** Access token JWT HS256 (STACK §7; spec 0C-1, alcance 4). */

export const ROLES = ['admin_tienda', 'admin_plataforma'] as const
export type Role = (typeof ROLES)[number]

export interface AccessClaims {
  userId: string
  role: Role
}

const ISSUER = 'digitalizatupyme'
const AUDIENCE = 'digitalizatupyme-api'

const PayloadSchema = z.object({ sub: z.uuid(), role: z.enum(ROLES) })

const toSeconds = (date: Date): number => Math.floor(date.getTime() / 1000)

export function signAccessToken(claims: AccessClaims, secret: string, ttlSeconds: number, now: Date): string {
  const iat = toSeconds(now)
  return jwt.sign({ role: claims.role, iat, exp: iat + ttlSeconds }, secret, {
    algorithm: 'HS256',
    subject: claims.userId,
    issuer: ISSUER,
    audience: AUDIENCE,
  })
}

/** Devuelve las claims si el token es válido para esta API; si no, `null` (nunca lanza). */
export function verifyAccessToken(token: string, secret: string, now: Date): AccessClaims | null {
  try {
    const payload = jwt.verify(token, secret, {
      algorithms: ['HS256'],
      issuer: ISSUER,
      audience: AUDIENCE,
      clockTimestamp: toSeconds(now),
    })
    const parsed = PayloadSchema.safeParse(payload)
    return parsed.success ? { userId: parsed.data.sub, role: parsed.data.role } : null
  } catch {
    return null
  }
}
