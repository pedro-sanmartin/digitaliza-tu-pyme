import { describe, expect, it, vi } from 'vitest'
import type { RouteLocationNormalized } from 'vue-router'
import type { User } from '@/features/auth/api/auth.api'
import type { StoreSetup } from '@/features/store'
import { resolveNavigation, safeRedirect } from './guards'
import { shouldRetry } from '../query'
import { ApiError } from '../http/api-error'

const route = (fullPath: string, meta: RouteLocationNormalized['meta'], query: Record<string, string> = {}) =>
  ({ fullPath, meta, query }) as unknown as RouteLocationNormalized

const session = (user: User | null) => ({
  restore: vi.fn(async () => {}),
  isAuthenticated: user !== null,
  user,
})

const owner: User = { id: '1', name: 'Rosa', email: 'r@p.cl', role: 'admin_tienda' }
const support: User = { id: '2', name: 'Soporte', email: 's@p.cl', role: 'admin_plataforma' }
const PRIVATE = { requiresAuth: true, roles: ['admin_tienda' as const] }

describe('safeRedirect (criterio 6)', () => {
  it.each(['/pedidos', '/pedidos?estado=nuevo', '/dashboard#kpi'])('acepta la ruta interna %s', (value) => {
    expect(safeRedirect(value)).toBe(value)
  })

  it.each(['https://malicioso.example', '//malicioso.example', '/\\malicioso.example', 'pedidos', '/login', '/login?x=1', undefined, ['/a']])(
    'rechaza %s',
    (value) => {
      expect(safeRedirect(value)).toBeNull()
    },
  )
})

describe('resolveNavigation (criterios 3 y 6)', () => {
  it('ruta privada sin sesión → login con redirect', async () => {
    const anonymous = session(null)
    await expect(resolveNavigation(route('/pedidos?x=1', PRIVATE), anonymous)).resolves.toEqual({
      name: 'login',
      query: { redirect: '/pedidos?x=1' },
    })
    expect(anonymous.restore).toHaveBeenCalled()
  })

  it('ruta privada con sesión y rol correcto → permite', async () => {
    await expect(resolveNavigation(route('/pedidos', PRIVATE), session(owner))).resolves.toBe(true)
  })

  it('rol que no corresponde → inicio de su rol', async () => {
    await expect(resolveNavigation(route('/pedidos', PRIVATE), session(support))).resolves.toBe('/admin/soporte')
  })

  it('login con sesión → redirect interno o dashboard; nunca un redirect externo', async () => {
    const login = { guestOnly: true }
    await expect(resolveNavigation(route('/login', login, { redirect: '/inventario' }), session(owner))).resolves.toBe('/inventario')
    await expect(resolveNavigation(route('/login', login), session(owner))).resolves.toBe('/dashboard')
    await expect(resolveNavigation(route('/login', login, { redirect: '//evil.example' }), session(owner))).resolves.toBe('/dashboard')
  })

  it('rutas públicas no consultan la sesión (la landing no pide refresh)', async () => {
    const anonymous = session(null)
    await expect(resolveNavigation(route('/', {}), anonymous)).resolves.toBe(true)
    expect(anonymous.restore).not.toHaveBeenCalled()
  })

  it('la 404 (loadSession) recupera la sesión pero nunca redirige (spec 0D-1)', async () => {
    const anonymous = session(null)
    await expect(resolveNavigation(route('/no-existe', { loadSession: true }), anonymous)).resolves.toBe(true)
    expect(anonymous.restore).toHaveBeenCalled()
    await expect(resolveNavigation(route('/no-existe', { loadSession: true }), session(owner))).resolves.toBe(true)
  })
})

describe('tienda y onboarding (spec 1B-2, decisión 2)', () => {
  const STORE_SCREEN = { ...PRIVATE, requiresStore: true }
  const ONBOARDING = { ...PRIVATE, onboarding: true }
  const setup = (value: StoreSetup | null) => vi.fn(async () => value)

  it('sin tienda, una pantalla de la tienda lleva al onboarding', async () => {
    await expect(resolveNavigation(route('/pedidos', STORE_SCREEN), session(owner), setup('none'))).resolves.toEqual({
      name: 'onboarding',
    })
  })

  it('con la tienda a medias se usa la app, y el onboarding sigue disponible', async () => {
    await expect(resolveNavigation(route('/pedidos', STORE_SCREEN), session(owner), setup('in_progress'))).resolves.toBe(true)
    await expect(resolveNavigation(route('/onboarding', ONBOARDING), session(owner), setup('in_progress'))).resolves.toBe(true)
    await expect(resolveNavigation(route('/onboarding', ONBOARDING), session(owner), setup('none'))).resolves.toBe(true)
  })

  it('con el onboarding completo, /onboarding lleva al dashboard', async () => {
    await expect(resolveNavigation(route('/onboarding', ONBOARDING), session(owner), setup('complete'))).resolves.toBe('/dashboard')
  })

  it('si no se pudo consultar la tienda, deja pasar (la pantalla muestra su error)', async () => {
    await expect(resolveNavigation(route('/pedidos', STORE_SCREEN), session(owner), setup(null))).resolves.toBe(true)
  })

  it('solo consulta la tienda con sesión de admin_tienda', async () => {
    const loader = setup('none')
    await resolveNavigation(route('/pedidos', STORE_SCREEN), session(null), loader)
    await resolveNavigation(route('/pedidos', STORE_SCREEN), session(support), loader)
    await resolveNavigation(route('/', {}), session(owner), loader)
    expect(loader).not.toHaveBeenCalled()
  })
})

describe('reintentos de TanStack Query', () => {
  it('reintenta errores de red y 5xx hasta 2 veces; nunca 4xx', async () => {
    const server = await ApiError.fromResponse(new Response(null, { status: 503 }))
    const client = await ApiError.fromResponse(new Response(null, { status: 404 }))
    expect(shouldRetry(0, ApiError.network())).toBe(true)
    expect(shouldRetry(1, server)).toBe(true)
    expect(shouldRetry(2, server)).toBe(false)
    expect(shouldRetry(0, client)).toBe(false)
    expect(shouldRetry(0, new Error('x'))).toBe(false)
  })
})
