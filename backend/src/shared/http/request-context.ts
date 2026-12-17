/** Propiedades que los middleware agregan a la petición de Express. */
declare module 'express-serve-static-core' {
  interface Request {
    /** Identificador de correlación de la petición (cabecera `x-correlation-id`). */
    correlationId: string
  }
}

export {}
