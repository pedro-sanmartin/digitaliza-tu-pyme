import bcrypt from 'bcrypt'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createPrisma } from '../../src/shared/db/prisma.js'
import { DEMO_STORE, DEMO_SUPPORT_USER, DEMO_USER } from '../../src/modules/demo/demo-data.js'
import { DEFAULT_PILOT_PASSWORD } from '../../src/modules/pilot/pilot-data.js'
import { seedPilot } from '../../src/modules/pilot/pilot-seed.js'
import { RESET_DEMO_JOB, resetDemo, resolveDemoPasswords, type ResetDemoEnv } from '../../src/jobs/reset-demo.job.js'
import { TEST_DATABASE_URL } from '../setup/test-database.js'
import { captureLogger } from '../helpers.js'

/** Job nocturno de la demo contra PostgreSQL real (spec 5B-2, criterios 1 y 2). */

const prisma = createPrisma(TEST_DATABASE_URL)
// 22-12-2026 12:00 y 23-12-2026 04:00 en Santiago (verano, UTC−3).
const DAY_ONE = new Date('2026-12-22T15:00:00Z')
const DAY_TWO = new Date('2026-12-23T07:00:00Z')
const PROD_ENV: ResetDemoEnv = {
  NODE_ENV: 'production',
  DEMO_MODE: 'true',
  DEMO_PASSWORD: 'Clave de prueba de la demo',
  SUPPORT_PASSWORD: 'Clave de prueba de soporte',
}

afterAll(async () => {
  await prisma.$disconnect()
})

beforeEach(async () => {
  await prisma.$executeRawUnsafe('TRUNCATE "ejecuciones_job", "auditoria", "sesiones", "pagos", "tiendas", "usuarios" RESTART IDENTITY CASCADE')
})

function run(env: ResetDemoEnv, now: Date) {
  const { logger, lines } = captureLogger()
  const result = resetDemo({ db: prisma, logger, clock: () => now, env, bcryptRounds: 4 })
  return { result, lines }
}

/** Huella de los datos: lo que no debe cambiar cuando el job se niega a correr. */
async function fingerprint() {
  return {
    users: await prisma.user.findMany({ orderBy: { email: 'asc' }, select: { id: true, email: true, passwordHash: true } }),
    stores: await prisma.store.findMany({ orderBy: { slug: 'asc' }, select: { id: true, slug: true } }),
    orders: await prisma.order.count(),
    products: await prisma.product.count(),
  }
}

/** Pedidos de la tienda demo creados el día de Chile de `now`. */
async function demoOrdersOn(now: Date): Promise<number> {
  const day = now.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' })
  const rows = await prisma.$queryRaw<{ count: bigint }[]>`
    SELECT COUNT(*) AS count FROM ventas v JOIN tiendas t ON t.id = v.tienda_id
    WHERE t.slug = ${DEMO_STORE.slug} AND to_char(v.creado_en AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') = ${day}`
  return Number(rows[0]?.count ?? 0)
}

describe('resolveDemoPasswords', () => {
  it('en producción exige DEMO_MODE y las dos contraseñas; fuera de producción usa las de desarrollo', () => {
    expect(resolveDemoPasswords(PROD_ENV)).toEqual({ password: PROD_ENV.DEMO_PASSWORD, supportPassword: PROD_ENV.SUPPORT_PASSWORD })
    expect(() => resolveDemoPasswords({ ...PROD_ENV, DEMO_MODE: undefined })).toThrow(/DEMO_MODE=true/)
    expect(() => resolveDemoPasswords({ ...PROD_ENV, DEMO_PASSWORD: '' })).toThrow(/DEMO_PASSWORD y SUPPORT_PASSWORD/)
    expect(() => resolveDemoPasswords({ ...PROD_ENV, SUPPORT_PASSWORD: undefined })).toThrow(/DEMO_PASSWORD y SUPPORT_PASSWORD/)
    const dev = resolveDemoPasswords({ NODE_ENV: 'development' })
    expect(dev.password.length).toBeGreaterThan(0)
    expect(dev.supportPassword.length).toBeGreaterThan(0)
  })
})

describe('resetDemo', () => {
  it('restablece la demo con fechas de hoy y las contraseñas de las variables, y registra la ejecución (criterio 1)', async () => {
    const first = await run(PROD_ENV, DAY_ONE).result
    expect(first).toMatchObject({ status: 'ok', detail: null })
    expect(first.affectedRows).toBeGreaterThan(0)

    // Un visitante cambia la demo: renombra la tienda, cambia un precio y agrega un producto.
    const store = await prisma.store.findUniqueOrThrow({ where: { slug: DEMO_STORE.slug }, include: { products: true } })
    const original = store.products.map((product) => [product.name, product.priceClp]).sort()
    await prisma.store.update({ where: { id: store.id }, data: { name: 'Cambiada por un visitante' } })
    await prisma.product.updateMany({ where: { storeId: store.id }, data: { priceClp: 1 } })
    await prisma.product.create({ data: { storeId: store.id, sku: 'VISITA-1', name: 'Producto de un visitante', priceClp: 500 } })

    const { result, lines } = run(PROD_ENV, DAY_TWO)
    const second = await result
    expect(second).toMatchObject({ status: 'ok', affectedRows: first.affectedRows, detail: null })

    const restored = await prisma.store.findUniqueOrThrow({ where: { slug: DEMO_STORE.slug }, include: { products: true } })
    expect(restored.name).toBe(DEMO_STORE.name)
    expect(restored.products.map((product) => [product.name, product.priceClp]).sort()).toEqual(original)
    expect(await demoOrdersOn(DAY_TWO)).toBeGreaterThan(0)

    const user = await prisma.user.findUniqueOrThrow({ where: { email: DEMO_USER.email } })
    const support = await prisma.user.findUniqueOrThrow({ where: { email: DEMO_SUPPORT_USER.email } })
    expect(await bcrypt.compare(PROD_ENV.DEMO_PASSWORD ?? '', user.passwordHash)).toBe(true)
    expect(await bcrypt.compare(PROD_ENV.SUPPORT_PASSWORD ?? '', support.passwordHash)).toBe(true)

    const runs = await prisma.jobRun.findMany({ orderBy: { startedAt: 'asc' } })
    expect(runs.map((row) => [row.name, row.status])).toEqual([
      [RESET_DEMO_JOB, 'ok'],
      [RESET_DEMO_JOB, 'ok'],
    ])
    expect(runs.every((row) => row.finishedAt !== null)).toBe(true)
    // Los logs nunca llevan contraseñas.
    const logged = JSON.stringify(lines())
    expect(logged).not.toContain(PROD_ENV.DEMO_PASSWORD)
    expect(logged).not.toContain(PROD_ENV.SUPPORT_PASSWORD)
  })

  it.each([
    ['sin DEMO_MODE=true', { ...PROD_ENV, DEMO_MODE: 'false' }, /DEMO_MODE=true/],
    ['sin DEMO_PASSWORD', { ...PROD_ENV, DEMO_PASSWORD: undefined }, /DEMO_PASSWORD y SUPPORT_PASSWORD/],
    ['sin SUPPORT_PASSWORD', { ...PROD_ENV, SUPPORT_PASSWORD: '' }, /DEMO_PASSWORD y SUPPORT_PASSWORD/],
  ])('en producción %s termina en error sin tocar datos (criterio 1)', async (_label, env, message) => {
    await run(PROD_ENV, DAY_ONE).result
    const before = await fingerprint()

    const failed = await run(env, DAY_TWO).result
    expect(failed.status).toBe('error')
    expect(failed.affectedRows).toBe(0)
    expect(failed.detail).toMatch(message)

    expect(await fingerprint()).toEqual(before)
    expect(await demoOrdersOn(DAY_TWO)).toBe(0)
    const row = await prisma.jobRun.findUniqueOrThrow({ where: { id: failed.id } })
    expect(row).toMatchObject({ name: RESET_DEMO_JOB, status: 'error' })
  })

  it('no cambia las tiendas de ejemplo ni otras cuentas (criterio 2)', async () => {
    await seedPilot(prisma, { password: DEFAULT_PILOT_PASSWORD, bcryptRounds: 4, clock: () => DAY_ONE })
    await run(PROD_ENV, DAY_ONE).result
    const demoEmails = [DEMO_USER.email, DEMO_SUPPORT_USER.email]
    const others = async () => ({
      users: await prisma.user.findMany({
        where: { email: { notIn: demoEmails } },
        orderBy: { email: 'asc' },
        select: { id: true, email: true, passwordHash: true, updatedAt: true },
      }),
      stores: await prisma.store.findMany({
        where: { slug: { not: DEMO_STORE.slug } },
        orderBy: { slug: 'asc' },
        select: { id: true, name: true, updatedAt: true },
      }),
      orders: await prisma.order.count({ where: { store: { slug: { not: DEMO_STORE.slug } } } }),
      products: await prisma.product.count({ where: { store: { slug: { not: DEMO_STORE.slug } } } }),
    })
    const before = await others()
    expect(before.stores).toHaveLength(20)

    expect((await run(PROD_ENV, DAY_TWO).result).status).toBe('ok')
    expect(await others()).toEqual(before)
  })
})
