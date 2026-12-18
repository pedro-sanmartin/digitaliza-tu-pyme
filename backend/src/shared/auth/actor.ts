import type { Request } from 'express'
import '../http/request-context.js'
import { authOf } from './require-auth.js'

/** Quién hace la acción: el usuario de la sesión y el correlation id para la auditoría. */
export interface Actor {
  userId: string
  correlationId: string
}

/** Actor de un handler protegido por `requireAuth`. */
export function actorOf(req: Request): Actor {
  return { userId: authOf(req).userId, correlationId: req.correlationId }
}
