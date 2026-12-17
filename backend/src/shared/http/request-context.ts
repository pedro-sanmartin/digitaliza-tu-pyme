import type { AccessClaims } from '../auth/access-token.js'

/** Propiedades que los middleware agregan a la petición de Express. */
declare module 'express-serve-static-core' {
  interface Request {
    /** Identificador de correlación de la petición (cabecera `x-correlation-id`). */
    correlationId: string
    /** Usuario autenticado; solo existe después de `requireAuth`. */
    auth?: AccessClaims
  }
}

export {}
