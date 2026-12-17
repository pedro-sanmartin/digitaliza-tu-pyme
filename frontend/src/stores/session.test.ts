import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/app/http/api-error'
import { authApi } from '@/features/auth/api/auth.api'
import { useSessionStore } from './session'

const USER = { id: 'u-1', name: 'Rosa', email: 'rosa@pyme.cl', role: 'admin_tienda' as const }
const AUTH = { accessToken: 'tok', expiresIn: 900, user: USER }

const httpError = async (status: number) =>
  ApiError.fromResponse(
    new Response(JSON.stringify({ status, detail: 'x' }), { status, headers: { 'content-type': 'application/problem+json' } }),
  )

describe('store de sesión', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('empieza desconocida y login la deja autenticada, sin tocar el almacenamiento del navegador', async () => {
    vi.spyOn(authApi, 'login').mockResolvedValue(AUTH)
    const session = useSessionStore()
    expect(session.status).toBe('unknown')
    await session.login({ email: 'rosa@pyme.cl', password: 'secreta' })
    expect(session).toMatchObject({ status: 'authenticated', accessToken: 'tok', user: USER, isAuthenticated: true })
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })

  it('register crea la cuenta y deja la sesión iniciada (spec 1A-1)', async () => {
    const register = vi.spyOn(authApi, 'register').mockResolvedValue(AUTH)
    const session = useSessionStore()
    const input = { name: 'Rosa', email: 'rosa@pyme.cl', password: 'pan amasado', acceptPrivacy: true as const }
    await session.register(input)
    expect(register).toHaveBeenCalledWith(input)
    expect(session).toMatchObject({ status: 'authenticated', accessToken: 'tok', user: USER })
    expect(localStorage.length).toBe(0)
  })

  it('restore recupera la sesión con la cookie y solo lo intenta una vez', async () => {
    const refresh = vi.spyOn(authApi, 'refresh').mockResolvedValue(AUTH)
    const session = useSessionStore()
    await session.restore()
    await session.restore()
    expect(session.isAuthenticated).toBe(true)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('restore sin cookie (401) queda anónima', async () => {
    vi.spyOn(authApi, 'refresh').mockRejectedValue(await httpError(401))
    const session = useSessionStore()
    await session.restore()
    expect(session.status).toBe('anonymous')
  })

  it('restore sin conexión queda anónima (sin romper la navegación)', async () => {
    vi.spyOn(authApi, 'refresh').mockRejectedValue(ApiError.network())
    const session = useSessionStore()
    await session.restore()
    expect(session.status).toBe('anonymous')
  })

  it('refresh con error de servidor no borra la sesión y propaga el error', async () => {
    vi.spyOn(authApi, 'login').mockResolvedValue(AUTH)
    vi.spyOn(authApi, 'refresh').mockRejectedValue(await httpError(503))
    const session = useSessionStore()
    await session.login({ email: 'rosa@pyme.cl', password: 'x' })
    await expect(session.refresh()).rejects.toMatchObject({ status: 503 })
    expect(session.isAuthenticated).toBe(true)
  })

  it('logout limpia la sesión aunque la API falle', async () => {
    vi.spyOn(authApi, 'login').mockResolvedValue(AUTH)
    vi.spyOn(authApi, 'logout').mockRejectedValue(ApiError.network())
    const session = useSessionStore()
    await session.login({ email: 'rosa@pyme.cl', password: 'x' })
    await expect(session.logout()).rejects.toBeInstanceOf(ApiError)
    expect(session).toMatchObject({ status: 'anonymous', accessToken: null, user: null })
  })
})
