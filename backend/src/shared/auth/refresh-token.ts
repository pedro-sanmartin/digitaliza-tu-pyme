import { createHmac, randomBytes } from 'node:crypto'

/**
 * Refresh token opaco (no JWT). La BD guarda solo su HMAC-SHA256 con `JWT_REFRESH_SECRET`,
 * así una copia de la BD no sirve para renovar sesiones (spec 0C-1, alcance 5).
 */
export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashRefreshToken(token: string, secret: string): string {
  return createHmac('sha256', secret).update(token).digest('hex')
}
