import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSessionStore } from '@/stores/session'
import { ApiError } from './api-error'
import { createHttpClient, filenameFromDisposition } from './client'
import { http, onSessionExpired } from './index'

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json', ...headers },
  })

const problem = (status: number, detail: string, extra: Record<string, unknown> = {}) =>
  json(status, { type: 'about:blank', title: 'x', status, detail, correlationId: 'cid-123456', ...extra })

const USER = { id: 'u-1', name: 'Rosa', email: 'rosa@pyme.cl', role: 'admin_tienda' as const }

describe('createHttpClient', () => {
  it('envía JSON, cookie, correlation ID y Bearer', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json(200, { ok: true }))
    const client = createHttpClient({
      baseUrl: '/api/v1/',
      getAccessToken: () => 'tok-1',
      refreshSession: vi.fn(),
      onSessionExpired: vi.fn(),
      fetchImpl,
      createCorrelationId: () => 'cid-abcdefgh',
    })
    await expect(client.post('/x', { a: 1 })).resolves.toEqual({ ok: true })
    const [url, init] = fetchImpl.mock.calls[0] ?? []
    const headers = new Headers(init?.headers)
    expect(url).toBe('/api/v1/x')
    expect(init).toMatchObject({ method: 'POST', credentials: 'include', body: '{"a":1}' })
    expect(headers.get('authorization')).toBe('Bearer tok-1')
    expect(headers.get('x-correlation-id')).toBe('cid-abcdefgh')
    expect(headers.get('content-type')).toBe('application/json')
  })

  it('con auth: false no envía el token ni intenta refresh ante un 401', async () => {
    const refreshSession = vi.fn()
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(problem(401, 'Correo o contraseña incorrectos.'))
    const client = createHttpClient({ baseUrl: '', getAccessToken: () => 'tok', refreshSession, onSessionExpired: vi.fn(), fetchImpl })
    await expect(client.post('/auth/login', {}, { auth: false, retryOn401: false })).rejects.toMatchObject({
      status: 401,
      detail: 'Correo o contraseña incorrectos.',
    })
    expect(new Headers(fetchImpl.mock.calls[0]?.[1]?.headers).get('authorization')).toBeNull()
    expect(refreshSession).not.toHaveBeenCalled()
  })

  it('401 → refresh → reintenta una vez con el token nuevo', async () => {
    let token = 'viejo'
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(problem(401, 'Tu sesión expiró.'))
      .mockResolvedValueOnce(json(200, { ok: true }))
    const refreshSession = vi.fn(async () => {
      token = 'nuevo'
      return true
    })
    const client = createHttpClient({ baseUrl: '', getAccessToken: () => token, refreshSession, onSessionExpired: vi.fn(), fetchImpl })
    await expect(client.get('/x')).resolves.toEqual({ ok: true })
    expect(refreshSession).toHaveBeenCalledTimes(1)
    expect(new Headers(fetchImpl.mock.calls[1]?.[1]?.headers).get('authorization')).toBe('Bearer nuevo')
  })

  it('si el refresh falla, avisa sesión vencida y lanza el 401', async () => {
    const onSessionExpired = vi.fn()
    const client = createHttpClient({
      baseUrl: '',
      getAccessToken: () => 'x',
      refreshSession: async () => false,
      onSessionExpired,
      fetchImpl: async () => problem(401, 'Tu sesión expiró. Vuelve a iniciar sesión.'),
    })
    await expect(client.get('/x')).rejects.toBeInstanceOf(ApiError)
    expect(onSessionExpired).toHaveBeenCalledTimes(1)
  })

  it('sin respuesta lanza un ApiError de red', async () => {
    const client = createHttpClient({
      baseUrl: '',
      getAccessToken: () => null,
      refreshSession: vi.fn(),
      onSessionExpired: vi.fn(),
      fetchImpl: async () => {
        throw new TypeError('Failed to fetch')
      },
    })
    await expect(client.get('/x')).rejects.toMatchObject({
      kind: 'network',
      status: 0,
      detail: 'No pudimos conectar con el servidor. Revisa tu conexión e intenta nuevamente.',
    })
  })

  it('204 devuelve undefined', async () => {
    const client = createHttpClient({
      baseUrl: '',
      getAccessToken: () => null,
      refreshSession: vi.fn(),
      onSessionExpired: vi.fn(),
      fetchImpl: async () => new Response(null, { status: 204 }),
    })
    await expect(client.post('/auth/logout')).resolves.toBeUndefined()
  })
})

describe('ApiError', () => {
  it('lee problem+json con errores por campo', async () => {
    const error = await ApiError.fromResponse(
      problem(422, 'Revisa los campos marcados.', { errors: [{ path: 'email', message: 'Ingresa un correo válido.', code: 'invalid_format' }] }),
    )
    expect(error).toMatchObject({ kind: 'http', status: 422, correlationId: 'cid-123456' })
    expect(error.fieldError('email')).toBe('Ingresa un correo válido.')
    expect(error.fieldError('password')).toBeUndefined()
  })

  it('en 5xx nunca muestra el detalle técnico', async () => {
    const error = await ApiError.fromResponse(problem(500, 'stack interno'))
    expect(error.detail).toBe('Tuvimos un problema. Intenta nuevamente en unos minutos.')
  })

  it('tolera respuestas sin JSON', async () => {
    const error = await ApiError.fromResponse(new Response('Bad gateway', { status: 502, statusText: 'Bad Gateway' }))
    expect(error).toMatchObject({ status: 502, title: 'Bad Gateway' })
  })
})

describe('cliente de la app + store: refresh compartido (criterio 4)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('3 peticiones con 401 simultáneas disparan un solo POST /auth/refresh y todas se reintentan', async () => {
    const session = useSessionStore()
    session.accessToken = 'vencido'
    let refreshCalls = 0
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input)
      if (url.endsWith('/auth/refresh')) {
        refreshCalls += 1
        await new Promise((resolve) => setTimeout(resolve, 20))
        return json(200, { accessToken: 'fresco', expiresIn: 900, user: USER })
      }
      const auth = new Headers(init?.headers).get('authorization')
      return auth === 'Bearer fresco' ? json(200, { url }) : problem(401, 'Tu sesión expiró.')
    })
    vi.stubGlobal('fetch', fetchMock)

    const results = await Promise.all([http.get('/a'), http.get('/b'), http.get('/c')])

    expect(results).toEqual([{ url: '/api/v1/a' }, { url: '/api/v1/b' }, { url: '/api/v1/c' }])
    expect(refreshCalls).toBe(1)
    expect(session).toMatchObject({ accessToken: 'fresco', status: 'authenticated' })
    vi.unstubAllGlobals()
  })

  it('refresh rechazado: limpia la sesión y avisa una vez por petición', async () => {
    const session = useSessionStore()
    session.accessToken = 'vencido'
    const expired = vi.fn()
    onSessionExpired(expired)
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => problem(401, 'Tu sesión expiró. Vuelve a iniciar sesión.')))

    await expect(http.get('/a')).rejects.toMatchObject({ status: 401 })
    expect(session).toMatchObject({ accessToken: null, user: null, status: 'anonymous' })
    expect(expired).toHaveBeenCalledTimes(1)
    onSessionExpired(() => {})
    vi.unstubAllGlobals()
  })
})

describe('download (spec 2B-2, exportar inventario)', () => {
  const csv = (body: string, disposition?: string) =>
    new Response(body, {
      status: 200,
      headers: { 'content-type': 'text/csv; charset=utf-8', ...(disposition && { 'content-disposition': disposition }) },
    })

  it('devuelve el archivo y su nombre, con el token y refresh ante un 401', async () => {
    let token = 'viejo'
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(problem(401, 'Tu sesión expiró.'))
      .mockResolvedValueOnce(csv('﻿Producto;SKU\r\n', 'attachment; filename="inventario-2026-12-18.csv"'))
    const refreshSession = vi.fn(async () => {
      token = 'nuevo'
      return true
    })
    const client = createHttpClient({ baseUrl: '/api/v1', getAccessToken: () => token, refreshSession, onSessionExpired: vi.fn(), fetchImpl })

    const file = await client.download('/inventory/export?estado=agotado')
    expect(file.filename).toBe('inventario-2026-12-18.csv')
    expect(await file.blob.text()).toContain('Producto;SKU')
    expect(refreshSession).toHaveBeenCalledTimes(1)
    const headers = new Headers(fetchImpl.mock.calls[1]?.[1]?.headers)
    expect(fetchImpl.mock.calls[1]?.[0]).toBe('/api/v1/inventory/export?estado=agotado')
    expect(headers.get('authorization')).toBe('Bearer nuevo')
    expect(headers.get('accept')).toBe('*/*')
  })

  it('un error de la API llega como ApiError', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(problem(409, 'Crea tu tienda antes de administrar el inventario.'))
    const client = createHttpClient({ baseUrl: '', getAccessToken: () => 't', refreshSession: vi.fn(), onSessionExpired: vi.fn(), fetchImpl })
    await expect(client.download('/inventory/export')).rejects.toBeInstanceOf(ApiError)
  })

  it.each([
    ['attachment; filename="inventario-2026-12-18.csv"', 'inventario-2026-12-18.csv'],
    ['attachment; filename=reporte.csv', 'reporte.csv'],
    ['attachment; filename="../../etc/x.csv"', '.._.._etc_x.csv'],
    ['attachment', null],
    [null, null],
  ])('nombre del archivo de %j', (header, expected) => {
    expect(filenameFromDisposition(header)).toBe(expected)
  })
})
