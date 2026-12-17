/** Error de la API en formato RFC 7807 (spec 0B-1) o de red, tipado para las pantallas. */

export interface FieldError {
  path: string
  message: string
  code: string
}

interface ProblemBody {
  title?: unknown
  detail?: unknown
  errors?: unknown
  correlationId?: unknown
}

const NETWORK_MESSAGE = 'No pudimos conectar con el servidor. Revisa tu conexión e intenta nuevamente.'
const SERVER_MESSAGE = 'Tuvimos un problema. Intenta nuevamente en unos minutos.'

function isFieldError(value: unknown): value is FieldError {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  return typeof candidate.path === 'string' && typeof candidate.message === 'string'
}

export class ApiError extends Error {
  /** `http`: la API respondió con un error; `network`: no hubo respuesta. */
  readonly kind: 'http' | 'network'
  /** 0 en errores de red. */
  readonly status: number
  readonly title: string
  /** Mensaje para mostrar a la persona (el `detail` de la API o uno genérico). */
  readonly detail: string
  readonly errors: FieldError[]
  readonly correlationId: string | undefined

  private constructor(init: {
    kind: 'http' | 'network'
    status: number
    title: string
    detail: string
    errors?: FieldError[]
    correlationId?: string | undefined
  }) {
    super(init.detail)
    this.name = 'ApiError'
    this.kind = init.kind
    this.status = init.status
    this.title = init.title
    this.detail = init.detail
    this.errors = init.errors ?? []
    this.correlationId = init.correlationId
  }

  static network(): ApiError {
    return new ApiError({ kind: 'network', status: 0, title: 'Sin conexión', detail: NETWORK_MESSAGE })
  }

  static async fromResponse(response: Response): Promise<ApiError> {
    let body: ProblemBody = {}
    if ((response.headers.get('content-type') ?? '').includes('json')) {
      try {
        body = (await response.json()) as ProblemBody
      } catch {
        body = {}
      }
    }
    const fallback = response.status >= 500 ? SERVER_MESSAGE : 'No pudimos completar la solicitud.'
    return new ApiError({
      kind: 'http',
      status: response.status,
      title: typeof body.title === 'string' ? body.title : response.statusText,
      // En 5xx nunca se muestra el detalle técnico: siempre el mensaje genérico.
      detail: response.status < 500 && typeof body.detail === 'string' ? body.detail : fallback,
      errors: Array.isArray(body.errors) ? body.errors.filter(isFieldError) : [],
      correlationId:
        typeof body.correlationId === 'string' ? body.correlationId : (response.headers.get('x-correlation-id') ?? undefined),
    })
  }

  /** Mensaje del primer error de un campo (422), si existe. */
  fieldError(path: string): string | undefined {
    return this.errors.find((error) => error.path === path)?.message
  }
}
