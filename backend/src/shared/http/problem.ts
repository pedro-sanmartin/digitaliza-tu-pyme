import type { Request, Response } from 'express'

/** Errores RFC 9457 / 7807 (`application/problem+json`), spec 0B-1, alcance 6. */

export const PROBLEM_CONTENT_TYPE = 'application/problem+json'

export interface FieldError {
  path: string
  message: string
  code: string
}

export interface ProblemDetails {
  type: string
  title: string
  status: number
  detail?: string
  instance: string
  correlationId: string
  errors?: FieldError[]
}

/** Títulos en español para los estados que usa la API. */
const TITLES: Readonly<Record<number, string>> = {
  400: 'Solicitud inválida',
  401: 'No autenticado',
  403: 'Acceso denegado',
  404: 'Recurso no encontrado',
  409: 'Conflicto',
  413: 'Contenido demasiado grande',
  415: 'Tipo de contenido no soportado',
  422: 'Datos inválidos',
  429: 'Demasiadas solicitudes',
  500: 'Error interno',
  503: 'Servicio no disponible',
}

export function titleFor(status: number): string {
  return TITLES[status] ?? (status >= 500 ? 'Error interno' : 'Solicitud inválida')
}

/** Error controlado que la capa de servicios puede lanzar con un estado HTTP. */
export class HttpError extends Error {
  readonly status: number
  readonly detail: string | undefined
  readonly errors: FieldError[] | undefined
  /** Cabeceras extra de la respuesta (p. ej. `Retry-After` en un 429). */
  readonly headers: Readonly<Record<string, string>> | undefined

  constructor(status: number, detail?: string, errors?: FieldError[], headers?: Record<string, string>) {
    super(detail ?? titleFor(status))
    this.name = 'HttpError'
    this.status = status
    this.detail = detail
    this.errors = errors
    this.headers = headers
  }
}

export interface ProblemInput {
  detail?: string
  errors?: FieldError[]
}

export function buildProblem(status: number, instance: string, correlationId: string, input: ProblemInput = {}): ProblemDetails {
  const problem: ProblemDetails = { type: 'about:blank', title: titleFor(status), status, instance, correlationId }
  if (input.detail !== undefined) problem.detail = input.detail
  if (input.errors !== undefined) problem.errors = input.errors
  return problem
}

export function sendProblem(req: Request, res: Response, status: number, input: ProblemInput = {}): void {
  const body = buildProblem(status, req.originalUrl.split('?')[0] ?? '/', req.correlationId, input)
  res.status(status).type(PROBLEM_CONTENT_TYPE).send(JSON.stringify(body))
}
