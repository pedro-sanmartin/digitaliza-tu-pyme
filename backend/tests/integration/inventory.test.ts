import bcrypt from 'bcrypt'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../src/app.js'
import { createPrisma } from '../../src/shared/db/prisma.js'
import { captureLogger, testEnv } from '../helpers.js'

/** Criterios 1–7 de la spec 2B-1 contra PostgreSQL real. */

const prisma = createPrisma(process.env.DATABASE_URL ?? '')
afterAll(async () => {
  await prisma.$disconnect()
})

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "auditoria", "sesiones", "detalle_ventas", "ventas", "movimientos_inventario", "inventarios", "productos", "categorias", "suscripciones", "tiendas", "usuarios" RESTART IDENTITY CASCADE',
  )
})

const PASSWORD = 'pan amasado de la casa'
/** 18 de diciembre de 2026, 23:30 en Chile (02:30 UTC del día siguiente). */
const NOW = new Date('2026-12-19T02:30:00Z')
type App = ReturnType<typeof createApp>

function build() {
  return createApp({
    env: testEnv(),
    logger: captureLogger().logger,
    prisma,
    clock: () => NOW,
    rateLimit: { windowMs: 60_000, limit: 10_000 },
  })
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` })

async function owner(app: App, email = 'rosa@panaderia.cl', storeName = 'Panadería Doña Rosa') {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Rosa Pérez', email, password: PASSWORD, acceptPrivacy: true })
  expect(res.status).toBe(201)
  const token = res.body.accessToken as string
  const store = await request(app)
    .post('/api/v1/stores')
    .set(auth(token))
    .send({ name: storeName, category: 'panaderia', whatsapp: '9 1234 5678' })
  expect(store.status).toBe(201)
  return { token, storeId: store.body.store.id as string }
}

async function product(app: App, token: string, body: Record<string, unknown>): Promise<string> {
  const res = await request(app)
    .post('/api/v1/products')
    .set(auth(token))
    .send({ priceClp: 1500, stock: 10, ...body })
  expect(res.status).toBe(201)
  return res.body.product.id as string
}

const list = (app: App, token: string, query: Record<string, string | number> = {}) =>
  request(app).get('/api/v1/inventory').set(auth(token)).query(query)

const names = (res: request.Response): string[] => (res.body.items as { name: string }[]).map((item) => item.name)

const restock = (app: App, token: string, id: string, body: Record<string, unknown>) =>
  request(app).post(`/api/v1/inventory/${id}/restock`).set(auth(token)).send(body)

const adjust = (app: App, token: string, id: string, body: Record<string, unknown>) =>
  request(app).post(`/api/v1/inventory/${id}/adjust`).set(auth(token)).send(body)

/** Cuatro productos como en el mockup P5: uno agotado, dos bajos y uno normal. */
async function mockupStore(app: App, token: string) {
  return {
    queque: await product(app, token, { name: 'Queque de vainilla', stock: 0, minimumStock: 3, sku: 'QUE-01' }),
    empanada: await product(app, token, { name: 'Empanada de pino', stock: 3, minimumStock: 5 }),
    berlin: await product(app, token, { name: 'Berlín', stock: 2, minimumStock: 2, published: true }),
    marraqueta: await product(app, token, { name: 'Marraqueta', stock: 40, minimumStock: 10, sku: 'PAN-01' }),
  }
}

describe('lista del inventario (criterio 1)', () => {
  it('calcula el estado (RB-03), pone primero lo urgente y entrega los contadores de la tienda', async () => {
    const app = build()
    const { token } = await owner(app)
    await mockupStore(app, token)

    const res = await list(app, token)
    expect(res.status).toBe(200)
    expect(
      (res.body.items as { name: string; stock: { status: string } }[]).map((item) => [item.name, item.stock.status]),
    ).toEqual([
      ['Queque de vainilla', 'agotado'],
      ['Berlín', 'stock_bajo'],
      ['Empanada de pino', 'stock_bajo'],
      ['Marraqueta', 'disponible'],
    ])
    expect(res.body.items[0]).toMatchObject({
      name: 'Queque de vainilla',
      sku: 'QUE-01',
      imageUrl: null,
      published: false,
      stock: { current: 0, minimum: 3, status: 'agotado' },
    })
    expect(res.body.items[0].updatedAt).toEqual(expect.any(String))
    expect(res.body.summary).toEqual({ total: 4, inStock: 3, normal: 1, lowStock: 2, outOfStock: 1 })
    expect(res.body.pagination).toEqual({ page: 1, pageSize: 20, total: 4, totalPages: 1 })
  })

  it('filtra por estado y busca sin tildes, con los contadores siempre de toda la tienda', async () => {
    const app = build()
    const { token } = await owner(app)
    await mockupStore(app, token)

    const low = await list(app, token, { estado: 'stock_bajo' })
    expect(names(low)).toEqual(['Berlín', 'Empanada de pino'])
    expect(low.body.summary.total).toBe(4)
    expect(names(await list(app, token, { estado: 'agotado' }))).toEqual(['Queque de vainilla'])
    expect(names(await list(app, token, { estado: 'disponible' }))).toEqual(['Marraqueta'])
    expect(names(await list(app, token, { buscar: 'BERLIN' }))).toEqual(['Berlín'])
    expect(names(await list(app, token, { buscar: 'pan-0' }))).toEqual(['Marraqueta'])
    expect(names(await list(app, token, { buscar: 'pino', estado: 'agotado' }))).toEqual([])

    expect((await list(app, token, { estado: 'mas_vendidos' })).status).toBe(422)
    expect((await list(app, token, { pagina: 0 })).status).toBe(422)
  })

  it('pagina de a 20 y cuenta un producto sin fila de inventario como agotado', async () => {
    const app = build()
    const { token, storeId } = await owner(app)
    await prisma.product.createMany({
      data: Array.from({ length: 21 }, (_, i) => ({ storeId, name: `Producto ${String(i).padStart(2, '0')}`, priceClp: 1000 })),
    })

    const first = await list(app, token)
    expect(first.body.items).toHaveLength(20)
    expect(first.body.items[0].stock).toEqual({ current: 0, minimum: 0, status: 'agotado' })
    expect(first.body.pagination).toEqual({ page: 1, pageSize: 20, total: 21, totalPages: 2 })
    expect(names(await list(app, token, { pagina: 2 }))).toEqual(['Producto 20'])
    expect(first.body.summary).toEqual({ total: 21, inStock: 0, normal: 0, lowStock: 0, outOfStock: 21 })
  })

  it('sin tienda responde 409', async () => {
    const app = build()
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Rosa Pérez', email: 'sin@tienda.cl', password: PASSWORD, acceptPrivacy: true })
    const token = res.body.accessToken as string
    expect((await list(app, token)).status).toBe(409)
    expect((await request(app).get('/api/v1/inventory/alerts').set(auth(token))).status).toBe(409)
  })
})

describe('reponer y corregir (criterio 2)', () => {
  it('reponer suma, registra una entrada y queda auditado con su motivo', async () => {
    const app = build()
    const { token, storeId } = await owner(app)
    const id = await product(app, token, { name: 'Empanada de pino', stock: 3, minimumStock: 5 })

    const res = await restock(app, token, id, { quantity: 12, reason: 'Horneada de la tarde' })
    expect(res.status).toBe(200)
    expect(res.body.item).toMatchObject({ productId: id, stock: { current: 15, minimum: 5, status: 'disponible' } })

    const inventory = await prisma.inventory.findUniqueOrThrow({ where: { productId: id }, include: { movements: true } })
    expect(inventory.currentStock).toBe(15)
    expect(inventory.movements.map((m) => [m.type, m.quantity, m.reason])).toEqual(
      expect.arrayContaining([['entrada', 12, 'Horneada de la tarde']]),
    )
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'inventory.restock' } })
    expect(audit).toMatchObject({
      entity: 'inventario',
      entityId: inventory.id,
      storeId,
      reason: 'Horneada de la tarde',
      previousValue: { productId: id, stock: 3 },
      newValue: { productId: id, stock: 15, quantity: 12 },
    })
    expect(audit.actorId).toEqual(expect.any(String))
    expect(audit.correlationId).toEqual(expect.any(String))

    const noReason = await restock(app, token, id, { quantity: 1 })
    expect(noReason.status).toBe(200)
    expect((await prisma.auditLog.findFirstOrThrow({ where: { action: 'inventory.restock', reason: null } })).newValue).toEqual({
      productId: id,
      stock: 16,
      quantity: 1,
    })
  })

  it('reponer no deja pasar de 1.000.000 unidades', async () => {
    const app = build()
    const { token } = await owner(app)
    const id = await product(app, token, { name: 'Harina', stock: 999_990 })

    const res = await restock(app, token, id, { quantity: 11 })
    expect(res.status).toBe(422)
    expect(res.body.errors).toEqual([expect.objectContaining({ path: 'quantity' })])
    expect(res.body.detail).toContain('999.990')
    expect((await restock(app, token, id, { quantity: 10 })).status).toBe(200)
    expect((await restock(app, token, id, { quantity: 0 })).status).toBe(422)
  })

  it('corregir fija el valor, registra el ajuste con la diferencia y exige motivo', async () => {
    const app = build()
    const { token } = await owner(app)
    const id = await product(app, token, { name: 'Berlín', stock: 10, minimumStock: 2 })

    const down = await adjust(app, token, id, { stock: 7, reason: 'Merma' })
    expect(down.status).toBe(200)
    expect(down.body.item.stock).toEqual({ current: 7, minimum: 2, status: 'disponible' })
    const toZero = await adjust(app, token, id, { stock: 0, reason: 'Conteo' })
    expect(toZero.body.item.stock.status).toBe('agotado')
    expect((await adjust(app, token, id, { stock: 4, reason: 'Conteo' })).status).toBe(200)

    const movements = await prisma.inventoryMovement.findMany({
      where: { type: 'ajuste', inventory: { productId: id } },
      orderBy: { createdAt: 'asc' },
    })
    expect(movements.map((m) => [m.quantity, m.reason]).sort()).toEqual(
      [
        [-3, 'Merma'],
        [-7, 'Conteo'],
        [4, 'Conteo'],
      ].sort(),
    )
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'inventory.adjust', reason: 'Merma' } })
    expect(audit.previousValue).toEqual({ productId: id, stock: 10 })
    expect(audit.newValue).toEqual({ productId: id, stock: 7, quantity: -3 })

    const same = await adjust(app, token, id, { stock: 4, reason: 'Conteo' })
    expect(same.status).toBe(422)
    expect(same.body.errors).toEqual([{ path: 'stock', message: 'Ya tienes 4 unidades registradas.', code: 'custom' }])
    const withoutReason = await adjust(app, token, id, { stock: 5 })
    expect(withoutReason.status).toBe(422)
    expect(withoutReason.body.errors[0].path).toBe('reason')
    expect((await adjust(app, token, id, { stock: -1, reason: 'Conteo' })).status).toBe(422)
    expect((await prisma.inventory.findUniqueOrThrow({ where: { productId: id } })).currentStock).toBe(4)
  })

  it('el mínimo se cambia sin movimiento, se audita y recalcula el estado', async () => {
    const app = build()
    const { token } = await owner(app)
    const id = await product(app, token, { name: 'Marraqueta', stock: 8, minimumStock: 2 })
    const movementsBefore = await prisma.inventoryMovement.count()

    const res = await request(app).patch(`/api/v1/inventory/${id}`).set(auth(token)).send({ minimumStock: 8 })
    expect(res.status).toBe(200)
    expect(res.body.item.stock).toEqual({ current: 8, minimum: 8, status: 'stock_bajo' })
    expect(await prisma.inventoryMovement.count()).toBe(movementsBefore)
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'inventory.minimum' } })
    expect(audit.previousValue).toEqual({ productId: id, minimumStock: 2 })
    expect(audit.newValue).toEqual({ productId: id, minimumStock: 8 })

    // El mismo valor no genera otra auditoría.
    expect((await request(app).patch(`/api/v1/inventory/${id}`).set(auth(token)).send({ minimumStock: 8 })).status).toBe(200)
    expect(await prisma.auditLog.count({ where: { action: 'inventory.minimum' } })).toBe(1)
    expect((await request(app).patch(`/api/v1/inventory/${id}`).set(auth(token)).send({ minimumStock: -1 })).status).toBe(422)
    expect((await request(app).patch(`/api/v1/inventory/${id}`).set(auth(token)).send({ stock: 3 })).status).toBe(422)
  })

  it('un producto sin fila de inventario la obtiene al reponer', async () => {
    const app = build()
    const { token, storeId } = await owner(app)
    const created = await prisma.product.create({ data: { storeId, name: 'Pan de seed', priceClp: 900 } })

    const res = await restock(app, token, created.id, { quantity: 5 })
    expect(res.status).toBe(200)
    expect(res.body.item.stock).toEqual({ current: 5, minimum: 0, status: 'disponible' })
    expect(await prisma.inventory.count({ where: { productId: created.id } })).toBe(1)
  })
})

describe('concurrencia (criterio 3)', () => {
  it('dos reposiciones simultáneas suman las dos', async () => {
    const app = build()
    const { token } = await owner(app)
    const id = await product(app, token, { name: 'Empanada de pino', stock: 3 })

    const results = await Promise.all(
      Array.from({ length: 5 }, () => restock(app, token, id, { quantity: 2 })),
    )
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200])
    expect((await prisma.inventory.findUniqueOrThrow({ where: { productId: id } })).currentStock).toBe(13)
    expect(await prisma.inventoryMovement.count({ where: { type: 'entrada', quantity: 2 } })).toBe(5)
  })

  it('correcciones simultáneas nunca dejan el stock negativo ni pierden movimientos', async () => {
    const app = build()
    const { token } = await owner(app)
    const id = await product(app, token, { name: 'Berlín', stock: 10 })

    const results = await Promise.all([
      adjust(app, token, id, { stock: 0, reason: 'Conteo A' }),
      restock(app, token, id, { quantity: 4 }),
      adjust(app, token, id, { stock: 2, reason: 'Conteo B' }),
    ])
    expect(results.every((r) => r.status === 200 || r.status === 422)).toBe(true)
    const inventory = await prisma.inventory.findUniqueOrThrow({ where: { productId: id }, include: { movements: true } })
    expect(inventory.currentStock).toBeGreaterThanOrEqual(0)
    const signedSum = inventory.movements.reduce((sum, m) => sum + (m.type === 'salida' ? -m.quantity : m.quantity), 0)
    expect(signedSum).toBe(inventory.currentStock)
  })
})

describe('movimientos (criterio 4)', () => {
  it('llegan del más nuevo al más antiguo, máximo 20, con la cantidad con signo', async () => {
    const app = build()
    const { token } = await owner(app)
    const id = await product(app, token, { name: 'Pan amasado', stock: 0 })
    const inventory = await prisma.inventory.findUniqueOrThrow({ where: { productId: id } })
    const base = Date.parse('2026-12-01T12:00:00Z')
    await prisma.inventoryMovement.createMany({
      data: Array.from({ length: 24 }, (_, i) => ({
        inventoryId: inventory.id,
        type: i % 3 === 0 ? 'salida' : 'entrada',
        quantity: i + 1,
        reason: `Movimiento ${i + 1}`,
        createdAt: new Date(base + i * 60_000),
      })),
    })

    const res = await request(app).get(`/api/v1/inventory/${id}/movements`).set(auth(token))
    expect(res.status).toBe(200)
    expect(res.body.item).toMatchObject({ productId: id, name: 'Pan amasado' })
    expect(res.body.movements).toHaveLength(20)
    expect(res.body.movements[0]).toMatchObject({ type: 'entrada', quantity: 24, reason: 'Movimiento 24' })
    expect(res.body.movements[2]).toMatchObject({ type: 'salida', quantity: -22, reason: 'Movimiento 22' })
    expect(res.body.movements[19].reason).toBe('Movimiento 5')
    expect(res.body.movements[0].createdAt).toBe('2026-12-01T12:23:00.000Z')
  })

  it('un producto sin movimientos devuelve la lista vacía', async () => {
    const app = build()
    const { token, storeId } = await owner(app)
    const created = await prisma.product.create({ data: { storeId, name: 'Sin inventario', priceClp: 900 } })
    const res = await request(app).get(`/api/v1/inventory/${created.id}/movements`).set(auth(token))
    expect(res.status).toBe(200)
    expect(res.body.movements).toEqual([])
  })
})

describe('exportación CSV (criterio 5)', () => {
  it('UTF-8 con BOM, punto y coma, todas las filas del filtro y fórmulas neutralizadas', async () => {
    const app = build()
    const { token, storeId } = await owner(app)
    await mockupStore(app, token)
    await product(app, token, { name: '=HYPERLINK("http://malo")', stock: 1, minimumStock: 5, sku: '+56;9' })
    await prisma.product.createMany({
      data: Array.from({ length: 25 }, (_, i) => ({ storeId, name: `Extra ${String(i).padStart(2, '0')}`, priceClp: 1000 })),
    })

    const res = await request(app)
      .get('/api/v1/inventory/export')
      .set(auth(token))
      .buffer(true)
      .parse((response, done) => {
        const chunks: Buffer[] = []
        response.on('data', (chunk: Buffer) => chunks.push(chunk))
        response.on('end', () => done(null, Buffer.concat(chunks)))
      })
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8')
    expect(res.headers['content-disposition']).toBe('attachment; filename="inventario-2026-12-18.csv"')
    expect(res.headers['cache-control']).toBe('no-store')

    const bytes = res.body as Buffer
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    const lines = bytes.toString('utf8').slice(1).split('\r\n')
    expect(lines[0]).toBe('Producto;SKU;Stock actual;Stock mínimo;Estado;Visible en la vitrina')
    expect(lines).toHaveLength(1 + 30 + 1)
    expect(lines.at(-1)).toBe('')
    expect(lines).toContain('Berlín;;2;2;Stock bajo;Sí')
    expect(lines).toContain('Marraqueta;PAN-01;40;10;Disponible;No')
    expect(lines).toContain(`"'=HYPERLINK(""http://malo"")";"'+56;9";1;5;Stock bajo;No`)

    const low = await request(app).get('/api/v1/inventory/export').set(auth(token)).query({ estado: 'stock_bajo' })
    const lowLines = low.text.replace('﻿', '').split('\r\n')
    expect(lowLines[0]).toBe('Producto;SKU;Stock actual;Stock mínimo;Estado;Visible en la vitrina')
    expect(lowLines.at(-1)).toBe('')
    // El orden de una celda que empieza con "=" depende de la intercalación de la base: se compara sin orden.
    expect(lowLines.slice(1, -1).sort()).toEqual(
      [
        `"'=HYPERLINK(""http://malo"")";"'+56;9";1;5;Stock bajo;No`,
        'Berlín;;2;2;Stock bajo;Sí',
        'Empanada de pino;;3;5;Stock bajo;No',
      ].sort(),
    )
    expect((await request(app).get('/api/v1/inventory/export').set(auth(token)).query({ pagina: 1 })).status).toBe(422)

    // Spec 3C-2, decisión 5: cada exportación queda en la auditoría con su filtro y sus filas.
    const audit = await prisma.auditLog.findMany({ where: { action: 'inventory.export' } })
    expect(audit).toHaveLength(2)
    expect(audit.map((entry) => ({ entityId: entry.entityId, storeId: entry.storeId, newValue: entry.newValue }))).toEqual(
      expect.arrayContaining([
        { entityId: storeId, storeId, newValue: { estado: 'todos', buscar: null, rows: 30 } },
        { entityId: storeId, storeId, newValue: { estado: 'stock_bajo', buscar: null, rows: 3 } },
      ]),
    )
    expect(audit.every((entry) => entry.actorId !== null)).toBe(true)
  })
})

describe('campana (criterio 6)', () => {
  it('cuenta los productos con stock bajo y los agotados', async () => {
    const app = build()
    const { token } = await owner(app)
    const empty = await request(app).get('/api/v1/inventory/alerts').set(auth(token))
    expect(empty.body).toEqual({ lowStock: 0, outOfStock: 0, total: 0 })

    const { queque } = await mockupStore(app, token)
    const res = await request(app).get('/api/v1/inventory/alerts').set(auth(token))
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ lowStock: 2, outOfStock: 1, total: 3 })

    await restock(app, token, queque, { quantity: 10 })
    expect((await request(app).get('/api/v1/inventory/alerts').set(auth(token))).body).toEqual({
      lowStock: 2,
      outOfStock: 0,
      total: 2,
    })
  })
})

describe('acceso (criterio 7)', () => {
  it('un producto de otra tienda responde 404 en cada endpoint y no se modifica', async () => {
    const app = build()
    const rosa = await owner(app)
    const juan = await owner(app, 'juan@almacen.cl', 'Almacén Don Juan')
    const id = await product(app, rosa.token, { name: 'Marraqueta', stock: 10, minimumStock: 2 })

    expect((await restock(app, juan.token, id, { quantity: 5 })).status).toBe(404)
    expect((await adjust(app, juan.token, id, { stock: 0, reason: 'Conteo' })).status).toBe(404)
    expect((await request(app).patch(`/api/v1/inventory/${id}`).set(auth(juan.token)).send({ minimumStock: 9 })).status).toBe(404)
    expect((await request(app).get(`/api/v1/inventory/${id}/movements`).set(auth(juan.token))).status).toBe(404)
    expect((await list(app, juan.token)).body.items).toEqual([])
    expect((await request(app).get('/api/v1/inventory/export').set(auth(juan.token))).text.split('\r\n')).toHaveLength(2)

    const untouched = await prisma.inventory.findUniqueOrThrow({ where: { productId: id } })
    expect([untouched.currentStock, untouched.minimumStock]).toEqual([10, 2])
    // Ningún cambio en la tienda de Rosa; la exportación de Juan es de su propia tienda (spec 3C-2).
    expect(await prisma.auditLog.count({ where: { action: { startsWith: 'inventory.', not: 'inventory.export' } } })).toBe(0)
    expect(await prisma.auditLog.count({ where: { action: 'inventory.export', storeId: { not: juan.storeId } } })).toBe(0)

    const missing = '00000000-0000-4000-8000-000000000000'
    expect((await restock(app, rosa.token, missing, { quantity: 1 })).status).toBe(404)
    expect((await restock(app, rosa.token, 'no-es-uuid', { quantity: 1 })).status).toBe(422)
  })

  it('sin sesión 401 y admin_plataforma 403', async () => {
    const app = build()
    const id = '00000000-0000-4000-8000-000000000000'
    const routes = [
      ['get', '/api/v1/inventory'],
      ['get', '/api/v1/inventory/alerts'],
      ['get', '/api/v1/inventory/export'],
      ['post', `/api/v1/inventory/${id}/restock`],
      ['post', `/api/v1/inventory/${id}/adjust`],
      ['patch', `/api/v1/inventory/${id}`],
      ['get', `/api/v1/inventory/${id}/movements`],
    ] as const
    for (const [method, path] of routes) {
      expect((await request(app)[method](path)).status, `${method} ${path}`).toBe(401)
    }

    await prisma.user.create({
      data: {
        name: 'Soporte',
        email: 'soporte@digitalizatupyme.cl',
        passwordHash: await bcrypt.hash(PASSWORD, 4),
        role: 'admin_plataforma',
      },
    })
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'soporte@digitalizatupyme.cl', password: PASSWORD })
    const token = login.body.accessToken as string
    for (const [method, path] of routes) {
      expect((await request(app)[method](path).set(auth(token))).status, `${method} ${path}`).toBe(403)
    }
  })
})
