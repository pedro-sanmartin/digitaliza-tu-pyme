import type { CookieOptions, Request, Response } from 'express'

/** Cookie del refresh token (STACK §7, D-24): solo viaja a `/api/v1/auth`. */
export const REFRESH_COOKIE = 'dtp_refresh'

const BASE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/api/v1/auth',
}

export function setRefreshCookie(res: Response, token: string, ttlSeconds: number): void {
  res.cookie(REFRESH_COOKIE, token, { ...BASE_OPTIONS, maxAge: ttlSeconds * 1000 })
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, BASE_OPTIONS)
}

/** Lee una cookie de la cabecera `Cookie` (sin dependencia extra; solo se usa la del refresh). */
export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie
  if (!header) return undefined
  for (const part of header.split(';')) {
    const separator = part.indexOf('=')
    if (separator === -1) continue
    if (part.slice(0, separator).trim() !== name) continue
    const value = part.slice(separator + 1).trim()
    try {
      return decodeURIComponent(value) || undefined
    } catch {
      return undefined
    }
  }
  return undefined
}
