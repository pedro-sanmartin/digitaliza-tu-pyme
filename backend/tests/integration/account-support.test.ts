import bcrypt from 'bcrypt'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../src/app.js'
import { DELETED } from '../../src/modules/account/account.service.js'
import { DEMO_USER } from '../../src/modules/demo/demo-data.js'
import { createPrisma } from '../../src/shared/db/prisma.js'
import { captureLogger, testEnv } from '../helpers.js'

/**
 * Criterios 1–4 de la spec 4D-1 contra PostgreSQL real: editar datos, soporte, NPS, descargar y eliminar
 * la cuenta. Las tiendas no usan el slug de la demo: esta base la comparte la E2E del frontend.
 */

const prisma = createPrisma(process.env.DATABASE_URL ?? '')
afterAll(async () => {
  await prisma.$disconnect()
})

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "pagos", "ejecuciones_job", "auditoria", "sesiones", "detalle_ventas", "ventas", "movimientos_inventario", "inventarios", "productos", "categorias", "suscripciones", "tickets_soporte", "encuestas_nps", "tiendas", "usuarios" RESTART IDENTITY CASCADE',
  )
})

const PASSWORD = 'pan amasado de la casa'
/** 21 de diciembre de 2026, 12:00 en Chile (UTC−3). */
const NOW = new Date('2026-12-21T15:00:00Z')
const DAY = 86_400_000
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
  userId: string
  storeId: string
  slug: string
  refresh: string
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
  const cookie = ([] as string[]).concat(register.headers['set-cookie'] ?? []).find((value) => value.startsWith('dtp_refresh=')) ?? ''
  return {
    token,
    userId: register.body.user.id as string,
    storeId: store.body.store.id as string,
    slug: store.body.store.slug as string,
    refresh: cookie.split(';')[0] ?? '',
  }
}

/** Cuenta `admin_plataforma` (en la demo la crea el seed). */
async function supportAgent(): Promise<string> {
  await prisma.user.create({
    data: {
      name: 'Equipo de soporte',
      email: 'soporte@plataforma.cl',
      passwordHash: await bcrypt.hash(PASSWORD, 4),
      role: 'admin_plataforma',
      privacyConsent: true,
      privacyConsentAt: NOW,
    },
  })
  const login = await request(build()).post('/api/v1/auth/login').send({ email: 'soporte@plataforma.cl', password: PASSWORD })
  expect(login.status).toBe(200)
  return login.body.accessToken as string
}

const ticketBody = { subject: 'No puedo subir fotos', category: 'catalogo', description: 'Al subir una foto de producto aparece un error.' }

describe('editar mis datos y los de la tienda (criterio 1)', () => {
  it('PATCH /account/me cambia el nombre con auditoría', async () => {
    const shop = await owner()
    const res = await request(build()).patch('/api/v1/account/me').set(auth(shop.token)).send({ name: '  Rosa Pérez Soto ' })
    expect(res.status).toBe(200)
    expect(res.body.user).toMatchObject({ name: 'Rosa Pérez Soto', email: 'rosa@laespiga.cl' })
    const audit = await prisma.auditLog.findFirst({ where: { action: 'user.update' } })
    expect(audit).toMatchObject({ actorId: shop.userId, previousValue: { name: 'Rosa Pérez' }, newValue: { name: 'Rosa Pérez Soto' } })

    expect((await request(build()).patch('/api/v1/account/me').set(auth(shop.token)).send({ name: 'R' })).status).toBe(422)
    expect((await request(build()).patch('/api/v1/account/me').send({ name: 'Rosa' })).status).toBe(401)
  })

  it('PATCH /stores/me edita nombre, rubro, WhatsApp y formas de pago; el slug no cambia', async () => {
    const shop = await owner()
    const res = await request(build())
      .patch('/api/v1/stores/me')
      .set(auth(shop.token))
      .send({ name: 'La Espiga de Ñuñoa', category: 'alimentos', whatsapp: '+56 9 8765 4321', paymentMethods: ['efectivo', 'transferencia'] })
    expect(res.status).toBe(200)
    expect(res.body.store).toMatchObject({
      name: 'La Espiga de Ñuñoa',
      slug: shop.slug,
      category: { code: 'alimentos' },
      whatsapp: '+56987654321',
      paymentMethods: ['efectivo', 'transferencia'],
    })
    const audit = await prisma.auditLog.findFirst({ where: { action: 'store.update' } })
    expect(audit?.newValue).toMatchObject({ name: 'La Espiga de Ñuñoa', whatsapp: '+56987654321' })

    const bad = await request(build())
      .patch('/api/v1/stores/me')
      .set(auth(shop.token))
      .send({ name: 'La Espiga', category: 'alimentos', whatsapp: '12', paymentMethods: [], slug: 'otra' })
    expect(bad.status).toBe(422)
  })
})

describe('soporte (criterio 2)', () => {
  it('el emprendedor crea tickets y solo ve los suyos; hasta 5 sin resolver', async () => {
    const rosa = await owner()
    const other = await owner('juan@verdu.cl', 'Verdulería Juan')
    const created = await request(build()).post('/api/v1/support/tickets').set(auth(rosa.token)).send(ticketBody)
    expect(created.status).toBe(201)
    expect(created.body.ticket).toMatchObject({
      subject: 'No puedo subir fotos',
      category: { code: 'catalogo', label: 'Productos e inventario' },
      status: 'abierto',
      reply: null,
    })
    expect((await request(build()).get('/api/v1/support/tickets').set(auth(rosa.token))).body.tickets).toHaveLength(1)
    expect((await request(build()).get('/api/v1/support/tickets').set(auth(other.token))).body.tickets).toHaveLength(0)

    for (let i = 0; i < 4; i += 1) {
      expect((await request(build()).post('/api/v1/support/tickets').set(auth(rosa.token)).send(ticketBody)).status).toBe(201)
    }
    const sixth = await request(build()).post('/api/v1/support/tickets').set(auth(rosa.token)).send(ticketBody)
    expect(sixth.status).toBe(409)
    expect(sixth.body.detail).toContain('5 solicitudes abiertas')

    const invalid = await request(build())
      .post('/api/v1/support/tickets')
      .set(auth(other.token))
      .send({ subject: 'Hi', category: 'nada', description: 'corto' })
    expect(invalid.status).toBe(422)
  })

  it('la bandeja lista, filtra, responde y resuelve; solo admin_plataforma', async () => {
    const rosa = await owner()
    const agent = await supportAgent()
    const { body } = await request(build()).post('/api/v1/support/tickets').set(auth(rosa.token)).send(ticketBody)
    const id = body.ticket.id as string

    expect((await request(build()).get('/api/v1/admin/support/tickets').set(auth(rosa.token))).status).toBe(403)
    const inbox = await request(build()).get('/api/v1/admin/support/tickets').set(auth(agent))
    expect(inbox.status).toBe(200)
    expect(inbox.body.counts).toEqual({ abierto: 1, en_curso: 0, resuelto: 0 })
    expect(inbox.body.tickets[0]).toMatchObject({
      id,
      store: { name: 'Panadería La Espiga', slug: rosa.slug },
      contact: { name: 'Rosa Pérez', email: 'rosa@laespiga.cl', whatsapp: '+56912345678' },
    })

    const resolveWithoutReply = await request(build()).patch(`/api/v1/admin/support/tickets/${id}`).set(auth(agent)).send({ status: 'resuelto' })
    expect(resolveWithoutReply.status).toBe(422)
    const progress = await request(build()).patch(`/api/v1/admin/support/tickets/${id}`).set(auth(agent)).send({ status: 'en_curso' })
    expect(progress.body.ticket.status).toBe('en_curso')
    const resolved = await request(build())
      .patch(`/api/v1/admin/support/tickets/${id}`)
      .set(auth(agent))
      .send({ status: 'resuelto', reply: 'Ya lo revisamos: intenta con una foto JPG de menos de 5 MB.' })
    expect(resolved.status).toBe(200)

    const mine = (await request(build()).get('/api/v1/support/tickets').set(auth(rosa.token))).body.tickets[0]
    expect(mine).toMatchObject({ status: 'resuelto', reply: 'Ya lo revisamos: intenta con una foto JPG de menos de 5 MB.', repliedAt: NOW.toISOString() })
    const filtered = await request(build()).get('/api/v1/admin/support/tickets?estado=resuelto').set(auth(agent))
    expect(filtered.body.tickets).toHaveLength(1)
    expect((await request(build()).get('/api/v1/admin/support/tickets').set(auth(agent))).body.tickets).toHaveLength(0)
    expect(await prisma.auditLog.count({ where: { action: 'ticket.update' } })).toBe(2)

    const unknown = await request(build())
      .patch('/api/v1/admin/support/tickets/00000000-0000-4000-8000-000000000000')
      .set(auth(agent))
      .send({ status: 'en_curso' })
    expect(unknown.status).toBe(404)
  })
})

describe('encuesta NPS (criterio 3)', () => {
  it('aparece desde los 7 días, se responde una vez y el resumen calcula el NPS', async () => {
    const rosa = await owner()
    const juan = await owner('juan@verdu.cl', 'Verdulería Juan')
    expect((await request(build()).get('/api/v1/nps/me').set(auth(rosa.token))).body).toEqual({ due: false })
    expect((await request(build()).post('/api/v1/nps').set(auth(rosa.token)).send({ score: 9 })).status).toBe(409)

    await prisma.store.updateMany({ data: { createdAt: new Date(NOW.getTime() - 10 * DAY) } })
    expect((await request(build()).get('/api/v1/nps/me').set(auth(rosa.token))).body).toEqual({ due: true })
    expect((await request(build()).post('/api/v1/nps').set(auth(rosa.token)).send({ score: 11 })).status).toBe(422)
    const saved = await request(build()).post('/api/v1/nps').set(auth(rosa.token)).send({ score: 10, comment: 'Me ordenó el negocio' })
    expect(saved.status).toBe(201)
    expect((await request(build()).get('/api/v1/nps/me').set(auth(rosa.token))).body).toEqual({ due: false })
    expect((await request(build()).post('/api/v1/nps').set(auth(rosa.token)).send({ score: 3 })).status).toBe(409)
    await request(build()).post('/api/v1/nps').set(auth(juan.token)).send({ score: 4 })

    // A los 90 días vuelve a aparecer.
    const later = () => new Date(NOW.getTime() + 90 * DAY)
    const relogin = await request(build(later)).post('/api/v1/auth/login').send({ email: 'rosa@laespiga.cl', password: PASSWORD })
    expect((await request(build(later)).get('/api/v1/nps/me').set(auth(relogin.body.accessToken))).body).toEqual({ due: true })

    const agent = await supportAgent()
    expect((await request(build()).get('/api/v1/admin/nps').set(auth(rosa.token))).status).toBe(403)
    const summary = await request(build()).get('/api/v1/admin/nps').set(auth(agent))
    expect(summary.body).toMatchObject({ days: 90, responses: 2, promoters: 1, passives: 0, detractors: 1, score: 0 })
    expect(summary.body.comments).toEqual([
      { score: 10, comment: 'Me ordenó el negocio', store: 'Panadería La Espiga', createdAt: NOW.toISOString() },
    ])
  })
})

describe('mis datos (criterio 4)', () => {
  async function withOrderAndTicket(shop: Owner): Promise<void> {
    await prisma.order.create({
      data: {
        storeId: shop.storeId,
        orderCode: '#0001',
        customerName: 'Ana Rojas',
        customerPhone: '+56911112222',
        customerEmail: 'ana@correo.cl',
        channel: 'whatsapp',
        subtotalClp: 3000,
        totalClp: 3000,
      },
    })
    await request(build()).post('/api/v1/support/tickets').set(auth(shop.token)).send(ticketBody)
  }

  it('descargar: JSON adjunto con todo, sin la contraseña, no-store y auditado', async () => {
    const shop = await owner()
    await withOrderAndTicket(shop)
    const res = await request(build()).get('/api/v1/account/export').set(auth(shop.token))
    expect(res.status).toBe(200)
    expect(res.headers['content-disposition']).toBe('attachment; filename=mis-datos-digitalizatupyme-2026-12-21.json')
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.body.user).toMatchObject({ email: 'rosa@laespiga.cl', phone: '+56912345678' })
    expect(res.body.store).toMatchObject({ slug: shop.slug })
    expect(res.body.orders[0]).toMatchObject({ customerName: 'Ana Rojas', customerEmail: 'ana@correo.cl' })
    expect(res.body.supportTickets).toHaveLength(1)
    expect(res.body.subscriptions).toHaveLength(1)
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/)
    expect(await prisma.auditLog.count({ where: { action: 'account.export' } })).toBe(1)
  })

  it('eliminar: anonimiza todo lo personal, cierra sesiones y libera el correo', async () => {
    const shop = await owner()
    await withOrderAndTicket(shop)
    const app = build()

    const wrong = await request(app).delete('/api/v1/account/me').set(auth(shop.token)).send({ password: 'otra', confirmation: 'ELIMINAR' })
    expect(wrong.status).toBe(401)
    const unconfirmed = await request(app).delete('/api/v1/account/me').set(auth(shop.token)).send({ password: PASSWORD, confirmation: 'si' })
    expect(unconfirmed.status).toBe(422)

    const res = await request(app).delete('/api/v1/account/me').set(auth(shop.token)).send({ password: PASSWORD, confirmation: 'eliminar' })
    expect(res.status).toBe(204)
    expect(String(res.headers['set-cookie'])).toMatch(/dtp_refresh=;/)

    const user = await prisma.user.findUniqueOrThrow({ where: { id: shop.userId } })
    expect(user).toMatchObject({
      name: DELETED.userName,
      email: DELETED.email(shop.userId),
      phone: null,
      active: false,
      passwordHash: DELETED.passwordHash,
    })
    const store = await prisma.store.findUniqueOrThrow({ where: { id: shop.storeId } })
    expect(store).toMatchObject({ name: DELETED.storeName, active: false, description: null })
    expect(store.slug).toMatch(/^eliminada-[0-9a-f]{12}$/)
    const order = await prisma.order.findFirstOrThrow({ where: { storeId: shop.storeId } })
    expect(order).toMatchObject({ customerName: DELETED.customerName, customerEmail: null, customerPhone: null, totalClp: 3000 })
    expect(await prisma.session.count({ where: { userId: shop.userId } })).toBe(0)
    expect(await prisma.supportTicket.count()).toBe(0)
    expect(await prisma.subscription.count({ where: { storeId: shop.storeId } })).toBe(1)

    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'account.delete' } })
    expect(JSON.stringify(audit.newValue)).not.toContain('rosa@laespiga.cl')

    // La sesión ya no sirve, la vitrina desaparece y el correo queda libre.
    expect((await request(app).get('/api/v1/auth/me').set(auth(shop.token))).status).toBe(401)
    expect((await request(app).post('/api/v1/auth/refresh').set('origin', 'http://localhost:5173').set('cookie', shop.refresh)).status).toBe(401)
    expect((await request(app).get(`/api/v1/storefront/${shop.slug}`)).status).toBe(404)
    expect((await request(app).post('/api/v1/auth/login').send({ email: 'rosa@laespiga.cl', password: PASSWORD })).status).toBe(401)
    const again = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Rosa Pérez', email: 'rosa@laespiga.cl', password: PASSWORD, acceptPrivacy: true })
    expect(again.status).toBe(201)
  })

  it('la cuenta demo no se puede eliminar', async () => {
    const demo = await owner(DEMO_USER.email, 'Panadería de prueba')
    const res = await request(build()).delete('/api/v1/account/me').set(auth(demo.token)).send({ password: PASSWORD, confirmation: 'ELIMINAR' })
    expect(res.status).toBe(409)
    expect(res.body.detail).toBe('La cuenta de demostración no se puede eliminar.')
    expect((await prisma.user.findUniqueOrThrow({ where: { id: demo.userId } })).active).toBe(true)
  })
})
