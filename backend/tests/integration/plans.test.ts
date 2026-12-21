import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../src/app.js'
import { EXPIRE_SUBSCRIPTIONS_JOB, expireSubscriptions } from '../../src/jobs/expire-subscriptions.job.js'
import { ACTIVATION_REASON, activateCommand } from '../../src/modules/plans/activate-command.js'
import { PlansService } from '../../src/modules/plans/plans.service.js'
import type { PrismaClient } from '../../src/shared/db/prisma.js'
import { createPrisma } from '../../src/shared/db/prisma.js'
import { captureLogger, testEnv } from '../helpers.js'

/**
 * Criterios 1–6 de la spec 4A-1 contra PostgreSQL real, con relojes fijos.
 * Las tiendas no usan el slug de la demo: esta base la comparte la E2E del frontend.
 */

const prisma = createPrisma(process.env.DATABASE_URL ?? '')
afterAll(async () => {
  await prisma.$disconnect()
})

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "ejecuciones_job", "auditoria", "sesiones", "detalle_ventas", "ventas", "movimientos_inventario", "inventarios", "productos", "categorias", "suscripciones", "tiendas", "usuarios" RESTART IDENTITY CASCADE',
  )
})

const PASSWORD = 'pan amasado de la casa'
/** 20 de diciembre de 2026, 12:00 en Chile (UTC−3). */
const NOW = new Date('2026-12-20T15:00:00Z')
const at = (iso: string) => () => new Date(iso)
const auth = (token: string) => ({ authorization: `Bearer ${token}` })

function build(clock = () => NOW) {
  return createApp({
    env: testEnv(),
    logger: captureLogger().logger,
    prisma,
    clock,
    rateLimit: { windowMs: 60_000, limit: 10_000 },
  })
}

interface Owner {
  token: string
  email: string
  storeId: string
  slug: string
}

async function owner(email = 'rosa@laespiga.cl', name = 'Panadería La Espiga'): Promise<Owner> {
  const app = build()
  const register = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Rosa Pérez', email, password: PASSWORD, acceptPrivacy: true })
  expect(register.status).toBe(201)
  const token = register.body.accessToken as string
  const store = await request(app).post('/api/v1/stores').set(auth(token)).send({ name, category: 'panaderia', whatsapp: '9 1234 5678' })
  expect(store.status).toBe(201)
  return { token, email, storeId: store.body.store.id as string, slug: store.body.store.slug as string }
}

const service = (clock = () => NOW) => new PlansService({ db: prisma, clock })
/** El plan de la tienda visto en otro momento: inicia sesión con ese reloj (el token de acceso dura 15 min). */
async function mine(shop: Owner, clock = () => NOW) {
  const app = build(clock)
  let token = shop.token
  if (clock() !== NOW) {
    const login = await request(app).post('/api/v1/auth/login').send({ email: shop.email, password: PASSWORD })
    expect(login.status).toBe(200)
    token = login.body.accessToken as string
  }
  return request(app).get('/api/v1/subscriptions/me').set(auth(token))
}
const activate = (shop: Owner, months = 1, clock = () => NOW) =>
  service(clock).activate({ storeId: shop.storeId, months, reason: 'Prueba' })

describe('GET /plans (criterio 1)', () => {
  it('pública: los planes activos por precio', async () => {
    const res = await request(build()).get('/api/v1/plans')
    expect(res.status).toBe(200)
    expect(res.body.plans).toEqual([
      { code: 'gratuito', name: 'Plan Gratuito', monthlyPriceClp: 0, productLimit: 100, advancedReports: false },
      { code: 'emprendedor', name: 'Plan Emprendedor', monthlyPriceClp: 9990, productLimit: null, advancedReports: true },
    ])
  })
})

describe('GET /subscriptions/me (criterio 2)', () => {
  it('una tienda nueva: plan gratuito sin término ni aviso', async () => {
    const shop = await owner()
    const res = await mine(shop)
    expect(res.status).toBe(200)
    expect(res.body.plan).toMatchObject({ code: 'gratuito', productLimit: 100 })
    expect(res.body.subscription).toMatchObject({ status: 'activa', endsAt: null, lastDay: null, daysLeft: null })
    expect(res.body.notice).toBeNull()
  })

  it('sin sesión 401; sin tienda 409', async () => {
    expect((await request(build()).get('/api/v1/subscriptions/me')).status).toBe(401)
    const register = await request(build())
      .post('/api/v1/auth/register')
      .send({ name: 'Ana Soto', email: 'ana@sintienda.cl', password: PASSWORD, acceptPrivacy: true })
    const res = await request(build()).get('/api/v1/subscriptions/me').set(auth(register.body.accessToken as string))
    expect(res.status).toBe(409)
    expect(res.body.detail).toBe('Crea tu tienda antes de ver tu plan.')
  })

  it('Plan Emprendedor: vigencia, días que quedan y aviso desde 3 días antes', async () => {
    const shop = await owner()
    await activate(shop)
    const today = await mine(shop)
    expect(today.body.plan).toMatchObject({ code: 'emprendedor', advancedReports: true })
    expect(today.body.subscription).toMatchObject({
      status: 'activa',
      endsAt: '2027-01-21T03:00:00.000Z',
      lastDay: '2027-01-20',
      daysLeft: 31,
    })
    expect(today.body.notice).toBeNull()

    const soon = await mine(shop, at('2027-01-18T15:00:00Z'))
    expect(soon.body.notice).toEqual({ kind: 'expiring', lastDay: '2027-01-20', daysLeft: 2 })
  })

  it('cada tienda ve solo la suya', async () => {
    const rosa = await owner()
    const luis = await owner('luis@elhorno.cl', 'Panadería El Horno')
    await activate(rosa)
    expect((await mine(luis)).body.plan.code).toBe('gratuito')
    expect((await mine(rosa)).body.plan.code).toBe('emprendedor')
  })
})

describe('PlansService.activate (criterio 3)', () => {
  it('activa por N meses: cierra la suscripción gratuita, cambia el plan y audita', async () => {
    const shop = await owner()
    const result = await activate(shop, 3)
    expect(result).toMatchObject({ planName: 'Plan Emprendedor', lastDay: '2027-03-20', extended: false })

    const subscriptions = await prisma.subscription.findMany({
      where: { storeId: shop.storeId },
      include: { plan: { select: { code: true } } },
      orderBy: { createdAt: 'asc' },
    })
    expect(subscriptions.map((row) => [row.plan.code, row.status])).toEqual([
      ['gratuito', 'cancelada'],
      ['emprendedor', 'activa'],
    ])
    expect(subscriptions[0]?.endsAt?.toISOString()).toBe(NOW.toISOString())
    const store = await prisma.store.findUniqueOrThrow({ where: { id: shop.storeId }, include: { plan: true } })
    expect(store.plan.code).toBe('emprendedor')

    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'plan.change', storeId: shop.storeId } })
    expect(audit).toMatchObject({ entity: 'tienda', entityId: shop.storeId, actorId: null, reason: 'Prueba' })
    expect(audit.previousValue).toEqual({ plan: 'gratuito', endsAt: null })
    expect(audit.newValue).toEqual({ plan: 'emprendedor', endsAt: '2027-03-21T03:00:00.000Z', months: 3, renewal: false })
  })

  it('si ya está vigente, extiende desde su término sin abrir otra suscripción', async () => {
    const shop = await owner()
    await activate(shop, 1)
    const renewal = await activate(shop, 2, at('2027-01-10T15:00:00Z'))
    expect(renewal).toMatchObject({ lastDay: '2027-03-20', extended: true })
    expect(await prisma.subscription.count({ where: { storeId: shop.storeId, status: 'activa' } })).toBe(1)
    const audits = await prisma.auditLog.findMany({ where: { action: 'plan.change', storeId: shop.storeId } })
    expect(audits).toHaveLength(2)
    expect(audits.map((row) => (row.newValue as { renewal: boolean }).renewal).sort()).toEqual([false, true])
  })

  it('rechaza meses fuera de 1 a 12 y el plan gratuito', async () => {
    const shop = await owner()
    await expect(activate(shop, 0)).rejects.toThrow('entre 1 y 12')
    await expect(activate(shop, 13)).rejects.toThrow('entre 1 y 12')
    await expect(service().activate({ storeId: shop.storeId, months: 1, planCode: 'gratuito', reason: 'x' })).rejects.toThrow(
      'Ese plan no se puede activar.',
    )
    expect(await prisma.auditLog.count({ where: { action: 'plan.change' } })).toBe(0)
  })
})

/** Crea `count` productos publicados, del más antiguo (índice 0) al más nuevo. */
async function publishedProducts(storeId: string, count: number): Promise<string[]> {
  await prisma.product.createMany({
    data: Array.from({ length: count }, (_, index) => ({
      storeId,
      name: `Producto ${index}`,
      priceClp: 1000,
      published: true,
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, index)),
    })),
  })
  const rows = await prisma.product.findMany({ where: { storeId }, orderBy: { createdAt: 'asc' }, select: { id: true } })
  return rows.map((row) => row.id)
}

async function sale(storeId: string, productId: string, quantity: number, createdAt: Date, status = 'entregado') {
  const code = `PED-${Math.random().toString(36).slice(2, 8)}`
  await prisma.order.create({
    data: {
      storeId,
      orderCode: code,
      customerName: 'Juan Pérez',
      channel: 'whatsapp',
      subtotalClp: quantity * 1000,
      totalClp: quantity * 1000,
      status,
      createdAt,
      deliveredAt: status === 'entregado' ? createdAt : null,
      items: { create: { productId, quantity, unitPriceClp: 1000, subtotalClp: quantity * 1000 } },
    },
  })
}

describe('job de vencimiento (criterios 4 y 5)', () => {
  /** Un día después del último día (20 de enero) de un plan activado el 20 de diciembre. */
  const AFTER = at('2027-01-21T15:00:00Z')

  it('vuelve al gratuito, deja publicados los 100 más vendidos, registra la ejecución y es idempotente', async () => {
    const shop = await owner()
    const other = await owner('luis@elhorno.cl', 'Panadería El Horno')
    await activate(shop)
    await activate(other, 2) // vence en febrero: no se toca
    const ids = await publishedProducts(shop.storeId, 105)
    // Los dos más antiguos se vendieron en los últimos 30 días: quedan publicados.
    await sale(shop.storeId, ids[0] ?? '', 3, new Date('2027-01-15T15:00:00Z'))
    await sale(shop.storeId, ids[1] ?? '', 1, new Date('2027-01-10T15:00:00Z'))
    // Una venta cancelada y una de hace más de 30 días no cuentan.
    await sale(shop.storeId, ids[2] ?? '', 9, new Date('2027-01-15T15:00:00Z'), 'cancelado')
    await sale(shop.storeId, ids[3] ?? '', 9, new Date('2026-11-01T15:00:00Z'))

    const { logger, lines } = captureLogger()
    const run = await expireSubscriptions({ db: prisma, logger, clock: AFTER })
    expect(run).toMatchObject({ status: 'ok', affectedRows: 1, detail: null })

    const store = await prisma.store.findUniqueOrThrow({ where: { id: shop.storeId }, include: { plan: true } })
    expect(store.plan.code).toBe('gratuito')
    expect(await prisma.product.count({ where: { storeId: shop.storeId } })).toBe(105)
    const unpublished = await prisma.product.findMany({ where: { storeId: shop.storeId, published: false }, select: { id: true } })
    // Sin ventas válidas, en empate quedan los más nuevos: salen los índices 2 a 6.
    expect(unpublished.map((row) => row.id).sort()).toEqual([ids[2], ids[3], ids[4], ids[5], ids[6]].sort())

    const subscriptions = await prisma.subscription.findMany({
      where: { storeId: shop.storeId },
      include: { plan: { select: { code: true } } },
      orderBy: { createdAt: 'asc' },
    })
    expect(subscriptions.map((row) => [row.plan.code, row.status])).toEqual([
      ['gratuito', 'cancelada'],
      ['emprendedor', 'vencida'],
      ['gratuito', 'activa'],
    ])

    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'plan.expire' } })
    expect(audit).toMatchObject({ storeId: shop.storeId, actorId: null, reason: 'Venció el plan' })
    expect(audit.newValue).toMatchObject({ plan: 'gratuito', lastDay: '2027-01-20', unpublished: 5 })

    expect((await prisma.store.findUniqueOrThrow({ where: { id: other.storeId }, include: { plan: true } })).plan.code).toBe(
      'emprendedor',
    )
    const jobRuns = await prisma.jobRun.findMany()
    expect(jobRuns).toHaveLength(1)
    expect(jobRuns[0]).toMatchObject({ name: EXPIRE_SUBSCRIPTIONS_JOB, status: 'ok', affectedRows: 1, detail: null })
    expect(jobRuns[0]?.finishedAt).not.toBeNull()
    expect(lines().map((line) => line.msg)).toEqual(['job iniciado', 'suscripciones vencidas', 'job terminado'])

    // Segunda pasada: nada que vencer.
    const again = await expireSubscriptions({ db: prisma, logger, clock: AFTER })
    expect(again).toMatchObject({ status: 'ok', affectedRows: 0 })
    expect(await prisma.auditLog.count({ where: { action: 'plan.expire' } })).toBe(1)
    expect(await prisma.product.count({ where: { storeId: shop.storeId, published: false } })).toBe(5)

    // El aviso "venció" en la campana por 7 días.
    const res = await mine(shop, AFTER)
    expect(res.body.plan.code).toBe('gratuito')
    expect(res.body.notice).toEqual({ kind: 'expired', lastDay: '2027-01-20', planName: 'Plan Emprendedor' })
  })

  it('una falla queda como error con su detalle, sin cambiar la tienda', async () => {
    const shop = await owner()
    await activate(shop)
    const failing = new Proxy(prisma, {
      get(target, property, receiver) {
        if (property === '$transaction') return () => Promise.reject(new Error('falla simulada'))
        return Reflect.get(target, property, receiver) as unknown
      },
    }) as PrismaClient
    const { logger } = captureLogger()
    const run = await expireSubscriptions({ db: failing, logger, clock: AFTER })
    expect(run.status).toBe('error')
    expect(run.detail).toBe(`tienda ${shop.storeId}: falla simulada`)
    const row = await prisma.jobRun.findUniqueOrThrow({ where: { id: run.id } })
    expect(row).toMatchObject({ status: 'error', affectedRows: 0, detail: `tienda ${shop.storeId}: falla simulada` })
    expect((await prisma.store.findUniqueOrThrow({ where: { id: shop.storeId }, include: { plan: true } })).plan.code).toBe(
      'emprendedor',
    )
  })
})

describe('npm run plan:activate (criterio 6)', () => {
  it('activa por slug y muestra el último día', async () => {
    const shop = await owner()
    const result = await activateCommand({ db: prisma, clock: () => NOW }, [shop.slug, '1'])
    expect(result).toEqual({ ok: true, message: `Plan Emprendedor activado para "${shop.slug}": vigente hasta el 2027-01-20 (hora de Chile).` })
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'plan.change' } })
    expect(audit.reason).toBe(ACTIVATION_REASON)
  })

  it('rechaza un slug inexistente, meses inválidos y argumentos de más', async () => {
    const shop = await owner()
    const run = (args: string[]) => activateCommand({ db: prisma, clock: () => NOW }, args)
    expect(await run(['no-existe', '1'])).toEqual({ ok: false, message: 'No existe una tienda con el slug "no-existe".' })
    expect((await run([shop.slug, '13'])).ok).toBe(false)
    expect((await run([shop.slug, '1.5'])).message).toContain('entre 1 y 12')
    expect((await run([shop.slug])).message).toContain('Uso: npm run plan:activate')
    expect((await run([shop.slug, '1', 'extra'])).ok).toBe(false)
    expect(await prisma.auditLog.count({ where: { action: 'plan.change' } })).toBe(0)
  })
})
