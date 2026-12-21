/**
 * Carga del piloto (spec 5A-1, decisión 1.a): 20 tiendas usando la app al mismo tiempo contra una API local
 * propia (puerto 3399, BD de prueba de los E2E), con `fetch` de Node y sin dependencias nuevas.
 * Cada tienda repite el uso de un día: entrar, mirar el dashboard, productos, inventario y pedidos, registrar
 * un pedido de WhatsApp y aceptarlo, ver el reporte, y un cliente que compra en su vitrina.
 * Mide promedio y p95 por endpoint. Metas: promedio < 500 ms y ningún 5xx. Al terminar borra las cuentas.
 * El login se informa aparte: su costo es el de bcrypt con 12 rondas (STACK_TECNOLOGICO, mínimo de seguridad),
 * y con 20 entradas en el mismo instante se encolan en el pool de libuv; se muestra también un login solo.
 * Uso: `npm run load:pilot` (requiere el Postgres de prueba de docker-compose en el puerto 5433).
 */
import { execSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'

const STORES = Number(process.env.LOAD_STORES ?? 20)
const ROUNDS = Number(process.env.LOAD_ROUNDS ?? 5)
const PORT = 3399
const BASE = `http://localhost:${PORT}/api/v1`
const GOAL_AVG_MS = 500
const PASSWORD = 'Carga del piloto 2026 pan'
const ROOT = resolve(import.meta.dirname, '..')

// Secretos solo de prueba (como los E2E). BCRYPT_ROUNDS queda en el valor de producción (12) para medir
// el login real; los límites por IP se apagan porque las 20 tiendas salen de la misma IP (solo NODE_ENV=test).
const env = {
  ...process.env,
  NODE_ENV: 'test',
  PORT: String(PORT),
  LOG_LEVEL: 'warn',
  DATABASE_URL:
    process.env.LOAD_DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5433/digitalizatupyme_test?schema=public',
  JWT_SECRET: 'load-only-access-secret-0123456789abcdef',
  JWT_REFRESH_SECRET: 'load-only-refresh-secret-0123456789abcdef',
  APP_ORIGIN: 'http://localhost:4399',
  RATE_LIMIT_DISABLED: 'true',
}

/** Salida del informe (la regla no-console del backend solo permite console.error). */
const print = (...parts: unknown[]) => process.stdout.write(`${parts.join(' ')}\n`)

const samples = new Map<string, number[]>()
const serverErrors: string[] = []
const unexpected: string[] = []

async function call<T>(label: string, method: string, path: string, init: { token?: string; body?: unknown; expect?: number } = {}): Promise<T> {
  const started = performance.now()
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(init.body !== undefined && { 'content-type': 'application/json' }),
      ...(init.token && { authorization: `Bearer ${init.token}` }),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  })
  const text = await res.text()
  const elapsed = performance.now() - started
  if (!samples.has(label)) samples.set(label, [])
  samples.get(label)?.push(elapsed)
  if (res.status >= 500) serverErrors.push(`${label} → ${res.status}`)
  else if (res.status !== (init.expect ?? 200)) unexpected.push(`${label} → ${res.status} ${text.slice(0, 120)}`)
  return (text ? JSON.parse(text) : undefined) as T
}

interface Store {
  email: string
  slug: string
  token: string
  products: string[]
}

/** Preparación (no se mide): cuenta, tienda y 8 productos con stock de sobra. */
async function setup(index: number): Promise<Store> {
  const email = `carga-${randomUUID().slice(0, 8)}-${index}@pyme.example`
  const { accessToken: token } = await call<{ accessToken: string }>('setup', 'POST', '/auth/register', {
    body: { name: `Tienda carga ${index}`, email, password: PASSWORD, acceptPrivacy: true },
    expect: 201,
  })
  const { store } = await call<{ store: { slug: string } }>('setup', 'POST', '/stores', {
    token,
    body: { name: `Almacén de carga ${index} ${randomUUID().slice(0, 4)}`, category: 'alimentos', whatsapp: '9 1234 5678', complete: true },
    expect: 201,
  })
  const products: string[] = []
  for (let n = 1; n <= 8; n++) {
    const { product } = await call<{ product: { id: string } }>('setup', 'POST', '/products', {
      token,
      body: { name: `Producto ${n}`, priceClp: 1000 * n, stock: 10_000, published: true },
      expect: 201,
    })
    products.push(product.id)
  }
  // Onboarding completo: la vitrina queda pública (decisión 2 de 3B-1).
  await call('setup', 'PATCH', '/stores/me/onboarding/2', { token, body: { complete: true } })
  await call('setup', 'PATCH', '/stores/me/onboarding/3', { token, body: { complete: true } })
  await call('setup', 'PATCH', '/stores/me/onboarding/4', { token, body: { paymentMethods: ['efectivo'], complete: true } })
  return { email, slug: store.slug, token, products }
}

/** Un "día" de uso de la tienda (se mide cada petición). */
async function day(store: Store, round: number): Promise<void> {
  const { accessToken: token } = await call<{ accessToken: string }>('POST /auth/login', 'POST', '/auth/login', {
    body: { email: store.email, password: PASSWORD },
  })
  await call('GET /dashboard', 'GET', '/dashboard', { token })
  await call('GET /products', 'GET', '/products', { token })
  await call('GET /inventory', 'GET', '/inventory', { token })
  await call('GET /orders', 'GET', '/orders', { token })
  const item = store.products[round % store.products.length]
  const { order } = await call<{ order: { id: string } }>('POST /orders', 'POST', '/orders', {
    token,
    body: { customerName: 'Juan Pérez', customerPhone: '', customerEmail: '', channel: 'whatsapp', items: [{ productId: item, quantity: 2 }] },
    expect: 201,
  })
  await call('PATCH /orders/{id}/status', 'PATCH', `/orders/${order.id}/status`, { token, body: { status: 'en_preparacion' } })
  await call('GET /reports/sales', 'GET', '/reports/sales', { token })
  await call('GET /storefront/{slug}', 'GET', `/storefront/${store.slug}`)
  await call('POST /storefront/{slug}/orders', 'POST', `/storefront/${store.slug}/orders`, {
    body: { customerName: 'Carmen Silva', customerPhone: '9 8765 4321', customerEmail: '', items: [{ productId: item, quantity: 1 }] },
    expect: 201,
  })
}

async function waitForApi(): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      if ((await fetch(`http://localhost:${PORT}/health/ready`)).ok) return
    } catch {
      // Todavía no responde.
    }
    await new Promise((done) => setTimeout(done, 300))
  }
  throw new Error('La API de carga no respondió')
}

const percentile = (values: number[], p: number) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)] ?? 0
}

// Comando fijo, sin datos externos.
execSync('npx prisma migrate deploy', { cwd: ROOT, env, stdio: 'pipe' })
const api = spawn(process.execPath, [resolve(ROOT, 'node_modules/tsx/dist/cli.mjs'), 'src/server.ts'], { cwd: ROOT, env, stdio: 'ignore' })
let failed = false
try {
  await waitForApi()
  const stores = await Promise.all(Array.from({ length: STORES }, (_, index) => setup(index + 1)))
  samples.delete('setup')
  // Referencia: un login sin nadie más entrando al mismo tiempo.
  const [first] = stores
  if (first) await call('POST /auth/login (sola)', 'POST', '/auth/login', { body: { email: first.email, password: PASSWORD } })
  const started = performance.now()
  await Promise.all(stores.map(async (store) => {
    for (let round = 0; round < ROUNDS; round++) await day(store, round)
  }))
  const seconds = (performance.now() - started) / 1000

  let total = 0
  print(`\n${STORES} tiendas en paralelo × ${ROUNDS} rondas · ${seconds.toFixed(1)} s\n`)
  print('Endpoint'.padEnd(32), 'n'.padStart(5), 'prom ms'.padStart(9), 'p95 ms'.padStart(9), 'máx ms'.padStart(9))
  for (const [label, values] of samples) {
    total += values.length
    const avg = values.reduce((sum, value) => sum + value, 0) / values.length
    const isLogin = label.startsWith('POST /auth/login')
    const mark = avg < GOAL_AVG_MS ? '' : isLogin ? '  ⚠ bcrypt 12 rondas (ver docs/QA_MVP.md)' : '  ✗'
    if (mark && !isLogin) failed = true
    print(
      label.padEnd(32),
      String(values.length).padStart(5),
      avg.toFixed(0).padStart(9),
      percentile(values, 95).toFixed(0).padStart(9),
      Math.max(...values).toFixed(0).padStart(9),
      mark,
    )
  }
  print(`\n${total} peticiones · ${(total / seconds).toFixed(0)} por segundo · 5xx: ${serverErrors.length}`)
  if (serverErrors.length) failed = true
  if (unexpected.length) {
    failed = true
    console.error(`Respuestas inesperadas (${unexpected.length}):\n  ${[...new Set(unexpected)].slice(0, 10).join('\n  ')}`)
  }

  // Limpieza: cada tienda borra su cuenta (no se mide).
  await Promise.all(stores.map(async (store) => {
    const { accessToken: token } = await call<{ accessToken: string }>('cleanup', 'POST', '/auth/login', { body: { email: store.email, password: PASSWORD } })
    await call('cleanup', 'DELETE', '/account/me', { token, body: { password: PASSWORD, confirmation: 'ELIMINAR' }, expect: 204 })
  }))
} finally {
  api.kill()
}

if (failed) {
  console.error(`\n✗ No se cumplen las metas (promedio < ${GOAL_AVG_MS} ms por endpoint, sin 5xx ni respuestas inesperadas)`)
  process.exitCode = 1
} else {
  print(`\nMetas cumplidas: promedio < ${GOAL_AVG_MS} ms y ningún 5xx (el login se evalúa aparte, ver docs/QA_MVP.md).`)
}
