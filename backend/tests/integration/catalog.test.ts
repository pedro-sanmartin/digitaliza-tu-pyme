import bcrypt from 'bcrypt'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../src/app.js'
import { createPrisma } from '../../src/shared/db/prisma.js'
import {
  IMAGE_MAX_BYTES,
  ImageStorageUnavailable,
  cloudinarySignature,
  type ImageStorage,
  type StoredImage,
} from '../../src/shared/images/image-storage.js'
import { captureLogger, testEnv } from '../helpers.js'

/** Criterios 1–8 de la spec 2A-1 contra PostgreSQL real, con un doble de Cloudinary. */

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
const CLOUD = 'nube-prueba'
const SECRET = 'secreto-de-prueba'
type App = ReturnType<typeof createApp>

/** Doble de Cloudinary: imágenes en memoria y registro de borrados. */
class FakeCloudinary implements ImageStorage {
  readonly cloudName = CLOUD
  readonly images = new Map<string, StoredImage>()
  readonly destroyed: string[] = []
  down = false
  failDestroy = false

  signUpload(folder: string, timestamp: number) {
    return {
      cloudName: CLOUD,
      apiKey: 'clave-publica',
      timestamp,
      signature: cloudinarySignature({ allowed_formats: 'jpg,png,webp', folder, timestamp }, SECRET),
      folder,
      allowedFormats: 'jpg,png,webp',
      maxBytes: IMAGE_MAX_BYTES,
      uploadUrl: `https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`,
    }
  }

  async describe(publicId: string) {
    if (this.down) throw new ImageStorageUnavailable('caída simulada')
    return this.images.get(publicId) ?? null
  }

  async destroy(publicId: string) {
    if (this.failDestroy) throw new ImageStorageUnavailable('caída simulada')
    this.destroyed.push(publicId)
  }

  /** Simula una subida del navegador y devuelve la URL que entregaría Cloudinary. */
  upload(storeId: string, name: string, image: StoredImage = { bytes: 200_000, format: 'webp' }): string {
    const publicId = `digitalizatupyme/${storeId}/${name}`
    this.images.set(publicId, image)
    return `https://res.cloudinary.com/${CLOUD}/image/upload/v1712345678/${publicId}.${image.format === 'jpg' ? 'jpg' : image.format}`
  }
}

function build(images: ImageStorage | null = new FakeCloudinary()) {
  const log = captureLogger()
  const app = createApp({
    env: testEnv(),
    logger: log.logger,
    prisma,
    images,
    rateLimit: { windowMs: 60_000, limit: 10_000 },
  })
  return { app, log }
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` })

/** Cuenta admin_tienda con su tienda; devuelve el token y el id de la tienda. */
async function owner(app: App, email = 'rosa@panaderia.cl', storeName = 'Almacén La Esquina') {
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

const createProduct = (app: App, token: string, body: Record<string, unknown> = {}) =>
  request(app)
    .post('/api/v1/products')
    .set(auth(token))
    .send({ name: 'Marraqueta', priceClp: 2500, stock: 10, ...body })

const list = (app: App, token: string, query: Record<string, string | number> = {}) =>
  request(app).get('/api/v1/products').set(auth(token)).query(query)

const names = (res: request.Response): string[] => (res.body.items as { name: string }[]).map((item) => item.name)

const DAY = 24 * 60 * 60 * 1000
let orderCounter = 0

/** Registra un pedido de `quantity` unidades del producto, hace `daysAgo` días, en el estado dado. */
async function sell(storeId: string, productId: string, quantity: number, daysAgo = 1, status = 'entregado') {
  orderCounter += 1
  await prisma.order.create({
    data: {
      storeId,
      orderCode: `P-${orderCounter}`,
      customerName: 'Cliente',
      channel: 'whatsapp',
      subtotalClp: quantity * 1000,
      totalClp: quantity * 1000,
      status,
      createdAt: new Date(Date.now() - daysAgo * DAY),
      // CHECK ventas_entregado_en_chk (spec 3A-1).
      deliveredAt: status === 'entregado' ? new Date(Date.now() - daysAgo * DAY) : null,
      items: { create: { productId, quantity, unitPriceClp: 1000, subtotalClp: quantity * 1000 } },
    },
  })
}

describe('lista del catálogo (criterio 1)', () => {
  it('pagina de a 20, informa el total y el uso del plan', async () => {
    const { app } = build()
    const { token, storeId } = await owner(app)
    await prisma.product.createMany({
      data: Array.from({ length: 23 }, (_, i) => ({
        storeId,
        name: `Producto ${String(i).padStart(2, '0')}`,
        priceClp: 1000,
        createdAt: new Date(Date.now() - (23 - i) * 1000),
      })),
    })

    const first = await list(app, token)
    expect(first.status).toBe(200)
    expect(first.body.items).toHaveLength(20)
    expect(first.body.items[0]).toMatchObject({ name: 'Producto 22', category: null, soldLast30Days: 0 })
    expect(first.body.pagination).toEqual({ page: 1, pageSize: 20, total: 23, totalPages: 2 })
    expect(first.body.usage).toEqual({ used: 23, limit: 100, planName: 'Plan Gratuito' })

    const second = await list(app, token, { pagina: 2 })
    expect(names(second)).toEqual(['Producto 02', 'Producto 01', 'Producto 00'])
    const beyond = await list(app, token, { pagina: 9 })
    expect(beyond.body.items).toEqual([])
    expect(beyond.body.pagination.total).toBe(23)
  })

  it('busca por nombre o SKU sin distinguir mayúsculas ni tildes, y escapa comodines', async () => {
    const { app } = build()
    const { token } = await owner(app)
    await createProduct(app, token, { name: 'Pan de Pascua', sku: 'NAV-01' })
    await createProduct(app, token, { name: 'Café de grano' })
    await createProduct(app, token, { name: 'Ñoquis 100% caseros' })

    expect(names(await list(app, token, { buscar: 'CAFE' }))).toEqual(['Café de grano'])
    expect(names(await list(app, token, { buscar: 'nav-0' }))).toEqual(['Pan de Pascua'])
    expect(names(await list(app, token, { buscar: 'noquis' }))).toEqual(['Ñoquis 100% caseros'])
    expect(names(await list(app, token, { buscar: '100%' }))).toEqual(['Ñoquis 100% caseros'])
    expect(names(await list(app, token, { buscar: '%' }))).toEqual(['Ñoquis 100% caseros'])
    expect(names(await list(app, token, { buscar: '_' }))).toEqual([])
  })

  it('filtra por estado del stock (RB-03) y por categoría', async () => {
    const { app } = build()
    const { token } = await owner(app)
    const category = await request(app).post('/api/v1/categories').set(auth(token)).send({ name: 'Panes' })
    const categoryId = category.body.category.id as number
    await createProduct(app, token, { name: 'Agotado', stock: 0, minimumStock: 5, categoryId })
    await createProduct(app, token, { name: 'Bajo', stock: 5, minimumStock: 5 })
    await createProduct(app, token, { name: 'Disponible', stock: 6, minimumStock: 5, categoryId })

    const all = await list(app, token)
    expect(
      (all.body.items as { name: string; stock: { status: string } }[]).map((item) => [item.name, item.stock.status]),
    ).toEqual([
      ['Disponible', 'disponible'],
      ['Bajo', 'stock_bajo'],
      ['Agotado', 'agotado'],
    ])
    expect(names(await list(app, token, { filtro: 'agotado' }))).toEqual(['Agotado'])
    expect(names(await list(app, token, { filtro: 'stock_bajo' }))).toEqual(['Bajo'])
    expect(names(await list(app, token, { filtro: 'disponible' }))).toEqual(['Disponible'])
    expect(names(await list(app, token, { categoria: categoryId }))).toEqual(['Disponible', 'Agotado'])
    expect(names(await list(app, token, { categoria: 'sin' }))).toEqual(['Bajo'])
    expect(all.body.items[0].category).toEqual({ id: categoryId, name: 'Panes' })

    const invalid = await list(app, token, { filtro: 'raro' })
    expect(invalid.status).toBe(422)
    expect((await list(app, token, { orden: 'nombre' })).status).toBe(422)
  })

  it('"Más vendidos" suma los últimos 30 días sin pedidos cancelados (decisión 4)', async () => {
    const { app } = build()
    const { token, storeId } = await owner(app)
    const id = async (name: string) => (await createProduct(app, token, { name })).body.product.id as string
    const marraqueta = await id('Marraqueta')
    const hallulla = await id('Hallulla')
    const dobladita = await id('Dobladita')
    await id('Sin ventas')
    await sell(storeId, marraqueta, 4, 2)
    await sell(storeId, marraqueta, 3, 29)
    await sell(storeId, hallulla, 10, 1)
    await sell(storeId, hallulla, 50, 1, 'cancelado')
    await sell(storeId, dobladita, 99, 31)
    await sell(storeId, dobladita, 1, 0, 'nuevo')

    const top = await list(app, token, { filtro: 'mas_vendidos' })
    expect((top.body.items as { name: string; soldLast30Days: number }[]).map((i) => [i.name, i.soldLast30Days])).toEqual([
      ['Hallulla', 10],
      ['Marraqueta', 7],
      ['Dobladita', 1],
    ])
    expect(top.body.pagination.total).toBe(3)
  })

  it('sin tienda responde 409', async () => {
    const { app } = build()
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Rosa', email: 'sin@tienda.cl', password: PASSWORD, acceptPrivacy: true })
    const token = res.body.accessToken as string
    expect((await list(app, token)).status).toBe(409)
    expect((await request(app).get('/api/v1/categories').set(auth(token))).status).toBe(409)
    expect((await request(app).post('/api/v1/uploads/signature').set(auth(token))).status).toBe(409)
  })
})

describe('alta, precio y SKU (criterios 2 y 3)', () => {
  it('crea con descripción, SKU e imagen, y el detalle incluye si tiene ventas', async () => {
    const images = new FakeCloudinary()
    const { app } = build(images)
    const { token, storeId } = await owner(app)
    const imageUrl = images.upload(storeId, 'marraqueta')

    const created = await createProduct(app, token, { description: 'Crujiente', sku: 'PAN-001', imageUrl })
    expect(created.status).toBe(201)
    expect(created.body.product).toMatchObject({
      description: 'Crujiente',
      sku: 'PAN-001',
      imageUrl,
      categoryId: null,
      stock: { current: 10, minimum: 0, status: 'disponible' },
      hasSales: false,
    })

    const id = created.body.product.id as string
    await sell(storeId, id, 2)
    const detail = await request(app).get(`/api/v1/products/${id}`).set(auth(token))
    expect(detail.status).toBe(200)
    expect(detail.body.product).toMatchObject({ id, hasSales: true, soldLast30Days: 2 })
  })

  it('el producto 101 del plan gratuito responde 409 (RB-01)', async () => {
    const { app } = build()
    const { token, storeId } = await owner(app)
    await prisma.product.createMany({
      data: Array.from({ length: 100 }, (_, i) => ({ storeId, name: `Producto ${i}`, priceClp: 1000 })),
    })
    const res = await createProduct(app, token)
    expect(res.status).toBe(409)
    expect(res.body.detail).toBe('Llegaste al límite de 100 productos del Plan Gratuito. Cambia de plan para agregar más.')
    expect((await list(app, token)).body.usage).toEqual({ used: 100, limit: 100, planName: 'Plan Gratuito' })
  })

  it('precio negativo o con decimales → 422 (RB-07)', async () => {
    const { app } = build()
    const { token } = await owner(app)
    for (const priceClp of [-1, 10.5, '1000']) {
      const res = await createProduct(app, token, { priceClp })
      expect(res.status, String(priceClp)).toBe(422)
      expect(res.body.errors[0].path).toBe('priceClp')
    }
    const created = await createProduct(app, token)
    const patch = await request(app)
      .patch(`/api/v1/products/${created.body.product.id}`)
      .set(auth(token))
      .send({ priceClp: 99.9 })
    expect(patch.status).toBe(422)
  })

  it('SKU repetido en la tienda → 409 en sku; el mismo SKU en otra tienda es válido', async () => {
    const { app } = build()
    const rosa = await owner(app)
    const pepe = await owner(app, 'pepe@ferreteria.cl', 'Ferretería Don Pepe')
    expect((await createProduct(app, rosa.token, { sku: 'A-1' })).status).toBe(201)

    const repeated = await createProduct(app, rosa.token, { name: 'Otra', sku: 'A-1' })
    expect(repeated.status).toBe(409)
    expect(repeated.body.errors).toEqual([{ path: 'sku', message: 'Ya tienes un producto con ese SKU.', code: 'custom' }])
    expect((await createProduct(app, pepe.token, { sku: 'A-1' })).status).toBe(201)

    const other = await createProduct(app, rosa.token, { name: 'Tercero', sku: 'B-2' })
    const patch = await request(app)
      .patch(`/api/v1/products/${other.body.product.id}`)
      .set(auth(rosa.token))
      .send({ sku: 'A-1' })
    expect(patch.status).toBe(409)
    expect(patch.body.errors[0].path).toBe('sku')
  })
})

describe('edición y borrado (criterio 4)', () => {
  it('PATCH edita y audita solo los campos enviados que cambian', async () => {
    const { app } = build()
    const { token } = await owner(app)
    const created = await createProduct(app, token, { description: 'Antes' })
    const id = created.body.product.id as string

    const res = await request(app)
      .patch(`/api/v1/products/${id}`)
      .set(auth(token))
      .send({ priceClp: 2800, published: true, name: 'Marraqueta', description: '' })
    expect(res.status).toBe(200)
    expect(res.body.product).toMatchObject({ priceClp: 2800, published: true, description: null, name: 'Marraqueta' })

    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'product.update' } })
    expect(audit).toMatchObject({
      entityId: id,
      previousValue: { priceClp: 2500, published: false, description: 'Antes' },
      newValue: { priceClp: 2800, published: true, description: null },
    })
    expect(audit.correlationId).toBeTruthy()

    const empty = await request(app).patch(`/api/v1/products/${id}`).set(auth(token)).send({})
    expect(empty.status).toBe(422)
    const stock = await request(app).patch(`/api/v1/products/${id}`).set(auth(token)).send({ stock: 1 })
    expect(stock.status).toBe(422)
  })

  it('DELETE sin ventas borra producto, inventario y movimientos; con ventas → 409', async () => {
    const { app } = build()
    const { token, storeId } = await owner(app)
    const free = (await createProduct(app, token, { name: 'Sin ventas' })).body.product.id as string
    const sold = (await createProduct(app, token, { name: 'Con ventas' })).body.product.id as string
    await sell(storeId, sold, 1, 60, 'cancelado')

    const removed = await request(app).delete(`/api/v1/products/${free}`).set(auth(token))
    expect(removed.status).toBe(204)
    expect(await prisma.product.count({ where: { id: free } })).toBe(0)
    expect(await prisma.inventory.count({ where: { productId: free } })).toBe(0)
    expect(await prisma.inventoryMovement.count()).toBe(1)
    expect(await prisma.auditLog.count({ where: { action: 'product.delete', entityId: free } })).toBe(1)

    const blocked = await request(app).delete(`/api/v1/products/${sold}`).set(auth(token))
    expect(blocked.status).toBe(409)
    expect(blocked.body.detail).toBe('Este producto tiene ventas: ocúltalo de tu vitrina en vez de eliminarlo.')
    expect(await prisma.product.count({ where: { id: sold } })).toBe(1)

    expect((await request(app).delete(`/api/v1/products/${free}`).set(auth(token))).status).toBe(404)
    expect((await request(app).get('/api/v1/products/no-es-uuid').set(auth(token))).status).toBe(422)
  })
})

describe('categorías (criterio 5)', () => {
  it('crea, lista, renombra y borra dejando sus productos sin categoría', async () => {
    const { app } = build()
    const { token } = await owner(app)
    const create = (name: string) => request(app).post('/api/v1/categories').set(auth(token)).send({ name })

    const panes = await create('  Panes ')
    expect(panes.status).toBe(201)
    expect(panes.body.category).toEqual({ id: expect.any(Number), name: 'Panes', productCount: 0 })
    const tortas = await create('Tortas')
    const duplicated = await create('PANES')
    expect(duplicated.status).toBe(409)
    expect(duplicated.body.errors[0]).toMatchObject({ path: 'name' })
    expect((await create('x')).status).toBe(422)

    const panesId = panes.body.category.id as number
    const product = await createProduct(app, token, { categoryId: panesId })

    const listed = await request(app).get('/api/v1/categories').set(auth(token))
    expect(listed.body.items).toEqual([
      { id: panesId, name: 'Panes', productCount: 1 },
      { id: tortas.body.category.id, name: 'Tortas', productCount: 0 },
    ])

    const renamed = await request(app).patch(`/api/v1/categories/${panesId}`).set(auth(token)).send({ name: 'Panes y masas' })
    expect(renamed.status).toBe(200)
    expect(renamed.body.category.name).toBe('Panes y masas')
    const clash = await request(app).patch(`/api/v1/categories/${panesId}`).set(auth(token)).send({ name: 'tortas' })
    expect(clash.status).toBe(409)
    const sameName = await request(app).patch(`/api/v1/categories/${panesId}`).set(auth(token)).send({ name: 'Panes y masas' })
    expect(sameName.status).toBe(200)

    expect((await request(app).delete(`/api/v1/categories/${panesId}`).set(auth(token))).status).toBe(204)
    const after = await request(app).get(`/api/v1/products/${product.body.product.id}`).set(auth(token))
    expect(after.body.product).toMatchObject({ categoryId: null, category: null })

    const actions = (await prisma.auditLog.findMany({ where: { entity: 'categoria' }, orderBy: { createdAt: 'asc' } })).map(
      (entry) => entry.action,
    )
    expect(actions).toEqual(['category.create', 'category.create', 'category.update', 'category.delete'])
  })
})

describe('fotos (criterios 6 y 7)', () => {
  it('la firma es SHA-1 verificable y fija la carpeta de la tienda', async () => {
    const { app } = build()
    const { token, storeId } = await owner(app)
    const res = await request(app).post('/api/v1/uploads/signature').set(auth(token))
    expect(res.status).toBe(200)
    expect(res.body.folder).toBe(`digitalizatupyme/${storeId}`)
    expect(res.body.signature).toBe(
      cloudinarySignature({ allowed_formats: 'jpg,png,webp', folder: res.body.folder, timestamp: res.body.timestamp }, SECRET),
    )
    expect(Math.abs(res.body.timestamp - Date.now() / 1000)).toBeLessThan(60)
    expect(JSON.stringify(res.body)).not.toContain(SECRET)
  })

  it('rechaza fotos de otra carpeta, otra nube, más de 5 MB, formato no permitido o inexistentes', async () => {
    const images = new FakeCloudinary()
    const { app } = build(images)
    const { token, storeId } = await owner(app)
    const pepe = await owner(app, 'pepe@ferreteria.cl', 'Ferretería Don Pepe')

    const cases: [string, string][] = [
      ['otra carpeta', images.upload(pepe.storeId, 'martillo')],
      ['otra nube', images.upload(storeId, 'pan').replace(CLOUD, 'otra-nube')],
      ['más de 5 MB', images.upload(storeId, 'grande', { bytes: IMAGE_MAX_BYTES + 1, format: 'png' })],
      ['formato', images.upload(storeId, 'animada', { bytes: 1000, format: 'gif' }).replace('.gif', '.png')],
      ['inexistente', `https://res.cloudinary.com/${CLOUD}/image/upload/v1/digitalizatupyme/${storeId}/nunca.png`],
    ]
    for (const [label, imageUrl] of cases) {
      const res = await createProduct(app, token, { imageUrl })
      expect(res.status, label).toBe(422)
      expect(res.body.errors[0].path, label).toBe('imageUrl')
    }
    expect(await prisma.product.count()).toBe(0)

    images.down = true
    const down = await createProduct(app, token, { imageUrl: images.upload(storeId, 'ok') })
    expect(down.status).toBe(503)
  })

  it('sin Cloudinary configurado: firma y fotos → 503; sin foto se sigue pudiendo crear', async () => {
    const { app } = build(null)
    const { token, storeId } = await owner(app)
    const signature = await request(app).post('/api/v1/uploads/signature').set(auth(token))
    expect(signature.status).toBe(503)
    expect(signature.body.detail).toBe('Las fotos todavía no están disponibles. Intenta más tarde.')
    const withImage = await createProduct(app, token, {
      imageUrl: `https://res.cloudinary.com/${CLOUD}/image/upload/v1/digitalizatupyme/${storeId}/a.png`,
    })
    expect(withImage.status).toBe(503)
    expect((await createProduct(app, token)).status).toBe(201)
  })

  it('borra la foto anterior al reemplazarla, quitarla o eliminar el producto', async () => {
    const images = new FakeCloudinary()
    const { app } = build(images)
    const { token, storeId } = await owner(app)
    const first = images.upload(storeId, 'uno')
    const id = (await createProduct(app, token, { imageUrl: first })).body.product.id as string

    const second = images.upload(storeId, 'dos')
    const replaced = await request(app).patch(`/api/v1/products/${id}`).set(auth(token)).send({ imageUrl: second })
    expect(replaced.body.product.imageUrl).toBe(second)
    expect(images.destroyed).toEqual([`digitalizatupyme/${storeId}/uno`])

    await request(app).patch(`/api/v1/products/${id}`).set(auth(token)).send({ name: 'Sin cambio de foto' })
    expect(images.destroyed).toHaveLength(1)

    const cleared = await request(app).patch(`/api/v1/products/${id}`).set(auth(token)).send({ imageUrl: null })
    expect(cleared.body.product.imageUrl).toBeNull()
    expect(images.destroyed).toEqual([`digitalizatupyme/${storeId}/uno`, `digitalizatupyme/${storeId}/dos`])

    const third = images.upload(storeId, 'tres')
    const other = (await createProduct(app, token, { name: 'Otro', imageUrl: third })).body.product.id as string
    await request(app).delete(`/api/v1/products/${other}`).set(auth(token))
    expect(images.destroyed.at(-1)).toBe(`digitalizatupyme/${storeId}/tres`)
  })

  it('editar un producto con la foto ilustrada de la demo sin cambiarla no la revalida (5A-2)', async () => {
    const images = new FakeCloudinary()
    const { app } = build(images)
    const { token } = await owner(app)
    const id = (await createProduct(app, token)).body.product.id as string
    const demoImage = '/demo/productos/marraqueta.svg'
    await prisma.product.update({ where: { id }, data: { imageUrl: demoImage } })

    const same = await request(app)
      .patch(`/api/v1/products/${id}`)
      .set(auth(token))
      .send({ name: 'Marraqueta crujiente', imageUrl: demoImage })
    expect(same.status).toBe(200)
    expect(same.body.product.imageUrl).toBe(demoImage)
    expect(images.destroyed).toEqual([])

    const changed = await request(app)
      .patch(`/api/v1/products/${id}`)
      .set(auth(token))
      .send({ imageUrl: '/demo/productos/hallulla.svg' })
    expect(changed.status).toBe(422)
    expect(changed.body.errors[0].path).toBe('imageUrl')
  })

  it('si Cloudinary falla al borrar, el cambio se mantiene y queda un aviso en el log', async () => {
    const images = new FakeCloudinary()
    const { app, log } = build(images)
    const { token, storeId } = await owner(app)
    const imageUrl = images.upload(storeId, 'uno')
    const id = (await createProduct(app, token, { imageUrl })).body.product.id as string

    images.failDestroy = true
    const res = await request(app).delete(`/api/v1/products/${id}`).set(auth(token))
    expect(res.status).toBe(204)
    expect(await prisma.product.count()).toBe(0)
    const warning = log.lines().find((line) => line.msg === 'No se pudo borrar una foto en Cloudinary')
    expect(warning).toMatchObject({ level: 40, productId: id })
    expect(log.raw()).not.toContain(imageUrl)
    expect(log.raw()).not.toContain(SECRET)
  })
})

describe('aislamiento y permisos (criterio 8)', () => {
  it('un usuario no puede leer, editar ni borrar productos o categorías de otra tienda (404)', async () => {
    const { app } = build()
    const rosa = await owner(app)
    const pepe = await owner(app, 'pepe@ferreteria.cl', 'Ferretería Don Pepe')
    const product = (await createProduct(app, pepe.token, { name: 'Martillo' })).body.product.id as string
    const category = (await request(app).post('/api/v1/categories').set(auth(pepe.token)).send({ name: 'Herramientas' }))
      .body.category.id as number

    const as = rosa.token
    expect((await request(app).get(`/api/v1/products/${product}`).set(auth(as))).status).toBe(404)
    expect((await request(app).patch(`/api/v1/products/${product}`).set(auth(as)).send({ priceClp: 1 })).status).toBe(404)
    expect((await request(app).delete(`/api/v1/products/${product}`).set(auth(as))).status).toBe(404)
    expect((await request(app).patch(`/api/v1/categories/${category}`).set(auth(as)).send({ name: 'Mía' })).status).toBe(404)
    expect((await request(app).delete(`/api/v1/categories/${category}`).set(auth(as))).status).toBe(404)
    const own = (await createProduct(app, as)).body.product.id as string
    expect(
      (await request(app).patch(`/api/v1/products/${own}`).set(auth(as)).send({ categoryId: category })).status,
    ).toBe(404)
    expect((await list(app, as)).body.items).toHaveLength(1)
    expect((await request(app).get('/api/v1/categories').set(auth(as))).body.items).toEqual([])

    const untouched = await prisma.product.findUniqueOrThrow({ where: { id: product } })
    expect(untouched.priceClp).toBe(2500)
    expect(await prisma.category.count({ where: { id: category, name: 'Herramientas' } })).toBe(1)
  })

  it('sin sesión 401 y admin_plataforma 403', async () => {
    const { app } = build()
    const id = '00000000-0000-4000-8000-000000000000'
    const routes = [
      ['get', '/api/v1/products'],
      ['get', `/api/v1/products/${id}`],
      ['patch', `/api/v1/products/${id}`],
      ['delete', `/api/v1/products/${id}`],
      ['get', '/api/v1/categories'],
      ['post', '/api/v1/categories'],
      ['patch', '/api/v1/categories/1'],
      ['delete', '/api/v1/categories/1'],
      ['post', '/api/v1/uploads/signature'],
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
