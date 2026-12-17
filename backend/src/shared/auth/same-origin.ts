import type { RequestHandler } from 'express'
import { sendProblem } from '../http/problem.js'

/**
 * Protección CSRF de los endpoints que usan la cookie (spec 0C-1, decisión 6.a), además de
 * `SameSite=Strict`: la petición debe venir del frontend (`Origin` = `APP_ORIGIN`) o, si el
 * navegador no envía `Origin`, declararse del mismo origen con `Sec-Fetch-Site`.
 */
export function requireSameOrigin(appOrigin: string): RequestHandler {
  const allowed = new URL(appOrigin).origin
  return (req, res, next) => {
    const origin = req.get('origin')
    const fetchSite = req.get('sec-fetch-site')
    const ok = origin !== undefined ? origin === allowed : fetchSite === 'same-origin'
    if (ok) {
      next()
      return
    }
    sendProblem(req, res, 403, { detail: 'Origen de la solicitud no permitido.' })
  }
}
