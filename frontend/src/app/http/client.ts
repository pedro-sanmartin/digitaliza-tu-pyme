import { ApiError } from './api-error'

/**
 * Cliente HTTP único (.cursorrules §6; spec 0C-2, alcance 2). Sobre `fetch`, sin dependencias.
 * Ante un 401 pide UN refresh (compartido por todas las peticiones que fallen a la vez, ver
 * `refreshSession`) y reintenta la petición una sola vez.
 */

export interface RequestOptions {
  body?: unknown
  /** Enviar el access token (por defecto sí). Login, refresh y logout van sin él. */
  auth?: boolean
  /** Intentar refresh + reintento ante un 401 (por defecto, igual que `auth`). */
  retryOn401?: boolean
  signal?: AbortSignal
}

export interface HttpClientConfig {
  baseUrl: string
  getAccessToken: () => string | null
  /**
   * Renueva la sesión y devuelve `true` si hay un access token nuevo. Las llamadas simultáneas
   * deben compartir la misma promesa: un segundo refresh con el mismo token cerraría todas las
   * sesiones por la detección de reutilización (spec 0C-1).
   */
  refreshSession: () => Promise<boolean>
  /** La sesión no se pudo renovar: la app limpia el estado y lleva al login (decisión 3.a). */
  onSessionExpired: () => void
  fetchImpl?: typeof fetch
  createCorrelationId?: () => string
}

export interface HttpClient {
  request<T>(method: string, path: string, options?: RequestOptions): Promise<T>
  get<T>(path: string, options?: Omit<RequestOptions, 'body'>): Promise<T>
  post<T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>): Promise<T>
  patch<T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>): Promise<T>
  /** GET de un archivo (p. ej. el CSV del inventario, spec 2B-2) con el mismo token y refresh. */
  download(path: string, options?: Omit<RequestOptions, 'body'>): Promise<DownloadedFile>
}

export interface DownloadedFile {
  blob: Blob
  /** Nombre del `Content-Disposition`, o `null` si la API no lo envía. */
  filename: string | null
}

/** `attachment; filename="inventario-2026-12-18.csv"` → `inventario-2026-12-18.csv`. */
export function filenameFromDisposition(header: string | null): string | null {
  const match = header ? /filename="([^"]+)"|filename=([^;\s]+)/i.exec(header) : null
  const name = match?.[1] ?? match?.[2]
  return name ? name.replace(/[\\/]/g, '_') : null
}

const defaultCorrelationId = (): string => globalThis.crypto.randomUUID()

export function createHttpClient(config: HttpClientConfig): HttpClient {
  const fetchImpl = config.fetchImpl ?? ((input, init) => globalThis.fetch(input, init))
  const newCorrelationId = config.createCorrelationId ?? defaultCorrelationId
  const baseUrl = config.baseUrl.replace(/\/+$/, '')

  async function send(method: string, path: string, options: RequestOptions, accept = 'application/json'): Promise<Response> {
    const headers = new Headers({ accept, 'x-correlation-id': newCorrelationId() })
    if (options.body !== undefined) headers.set('content-type', 'application/json')
    const token = options.auth === false ? null : config.getAccessToken()
    if (token) headers.set('authorization', `Bearer ${token}`)
    try {
      return await fetchImpl(`${baseUrl}${path}`, {
        method,
        headers,
        credentials: 'include',
        ...(options.body !== undefined && { body: JSON.stringify(options.body) }),
        ...(options.signal && { signal: options.signal }),
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      throw ApiError.network()
    }
  }

  /** Envía la petición con refresh + reintento ante un 401; lanza `ApiError` si no es 2xx. */
  async function execute(method: string, path: string, options: RequestOptions, accept?: string): Promise<Response> {
    let response = await send(method, path, options, accept)

    const canRefresh = options.retryOn401 ?? options.auth !== false
    if (response.status === 401 && canRefresh) {
      if (!(await config.refreshSession())) {
        config.onSessionExpired()
        throw await ApiError.fromResponse(response)
      }
      response = await send(method, path, options, accept)
      if (response.status === 401) config.onSessionExpired()
    }

    if (!response.ok) throw await ApiError.fromResponse(response)
    return response
  }

  async function request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
    const response = await execute(method, path, options)
    if (response.status === 204 || response.headers.get('content-length') === '0') return undefined as T
    return (await response.json()) as T
  }

  return {
    request,
    get: (path, options) => request('GET', path, options),
    post: (path, body, options) => request('POST', path, { ...options, body }),
    patch: (path, body, options) => request('PATCH', path, { ...options, body }),
    async download(path, options) {
      const response = await execute('GET', path, { ...options }, '*/*')
      return { blob: await response.blob(), filename: filenameFromDisposition(response.headers.get('content-disposition')) }
    },
  }
}
