import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createPrisma } from '../../src/shared/db/prisma.js'

/** Criterios 1 y 2: la migración `init` crea el ER completo con sus reglas de integridad. */

const prisma = createPrisma(process.env.DATABASE_URL ?? '')

afterAll(async () => {
  await prisma.$disconnect()
})

const ER_TABLES = [
  'categorias',
  'detalle_ventas',
  'encuestas_nps',
  'inventarios',
  'movimientos_inventario',
  'pagos',
  'planes',
  'productos',
  'suscripciones',
  'tickets_soporte',
  'tiendas',
  'usuarios',
  'ventas',
]
const EXTENSION_TABLES = ['auditoria', 'ejecuciones_job', 'sesiones']
/**
 * Totales de las migraciones: 24 CHECK de init + 1 de auth_bloqueo_login + 2 de sesiones_motivo_revocacion +
 * 1 de tiendas_metodos_pago + 1 de ventas_entregado_en + 3 de ejecuciones_job + 3 nuevos de pagos_webpay
 * (que además reemplaza destino y estado) + 7 de soporte_nps, y 21 claves foráneas + 3 de pagos_webpay + 1 de soporte_nps.
 */
const CHECKS = 42
const FOREIGN_KEYS = 25
let userCounter = 0

/** Deja vacías las tablas de datos; `planes` conserva los 2 planes de la migración. */
beforeEach(async () => {
  const tables = [...ER_TABLES, ...EXTENSION_TABLES].filter((table) => table !== 'planes')
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((table) => `"${table}"`).join(', ')} RESTART IDENTITY CASCADE`)
})

async function seedStore(slug = 'mi-tienda') {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { code: 'gratuito' } })
  const user = await prisma.user.create({
    data: {
      name: 'Ana',
      email: `usuario${++userCounter}@pyme.cl`,
      passwordHash: 'hash',
      privacyConsent: true,
      privacyConsentAt: new Date(),
    },
  })
  return prisma.store.create({ data: { userId: user.id, planId: plan.id, name: 'Mi tienda', slug } })
}

async function seedProduct(storeId: string) {
  return prisma.product.create({ data: { storeId, name: 'Queque', priceClp: 5990 } })
}

async function seedOrder(storeId: string) {
  return prisma.order.create({
    data: { storeId, orderCode: 'ORD-1', customerName: 'Luis', channel: 'tienda', subtotalClp: 0, totalClp: 0 },
  })
}

describe('estructura (criterio 1)', () => {
  it('crea las 13 tablas del ER más sesiones y auditoría', async () => {
    const rows = await prisma.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> '_prisma_migrations'
      ORDER BY table_name`
    expect(rows.map((row) => row.table_name)).toEqual([...ER_TABLES, ...EXTENSION_TABLES].sort())
  })

  it('usa timestamptz en todas las fechas y enteros en los montos CLP', async () => {
    const rows = await prisma.$queryRaw<{ column_name: string; data_type: string }[]>`
      SELECT column_name, data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name <> '_prisma_migrations'
        AND (data_type LIKE 'timestamp%' OR column_name LIKE '%_clp')`
    for (const row of rows) {
      if (row.column_name.endsWith('_clp')) expect(row.data_type, row.column_name).toBe('integer')
      else expect(row.data_type, row.column_name).toBe('timestamp with time zone')
    }
    expect(rows.length).toBeGreaterThan(20)
  })

  it('tiene las restricciones CHECK, FK y UNIQUE esperadas', async () => {
    const rows = await prisma.$queryRaw<{ constraint_type: string; total: bigint }[]>`
      SELECT tc.constraint_type, count(*)::bigint AS total
      FROM information_schema.table_constraints tc
      WHERE tc.table_schema = 'public' AND tc.table_name <> '_prisma_migrations'
        AND tc.constraint_type IN ('CHECK', 'FOREIGN KEY')
        AND tc.constraint_name NOT LIKE '%_not_null'
      GROUP BY tc.constraint_type`
    const totals = Object.fromEntries(rows.map((row) => [row.constraint_type, Number(row.total)]))
    expect(totals['CHECK']).toBe(CHECKS)
    expect(totals['FOREIGN KEY']).toBe(FOREIGN_KEYS)

    const uniques = await prisma.$queryRaw<{ indexname: string }[]>`
      SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public' AND indexdef LIKE 'CREATE UNIQUE INDEX%' AND indexname NOT LIKE '%_pkey'`
    expect(uniques.map((row) => row.indexname)).toEqual(
      expect.arrayContaining([
        'usuarios_email_key',
        'tiendas_slug_key',
        'tiendas_usuario_id_key',
        'planes_codigo_key',
        'inventarios_producto_id_key',
        'pagos_orden_compra_key',
        'pagos_pasarela_id_pago_pasarela_key',
      ]),
    )
  })

  it('deja cargados los 2 planes obligatorios', async () => {
    const plans = await prisma.plan.findMany({ orderBy: { monthlyPriceClp: 'asc' } })
    expect(plans.map(({ code, monthlyPriceClp, productLimit, advancedReports, active }) => ({
      code,
      monthlyPriceClp,
      productLimit,
      advancedReports,
      active,
    }))).toEqual([
      { code: 'gratuito', monthlyPriceClp: 0, productLimit: 100, advancedReports: false, active: true },
      { code: 'emprendedor', monthlyPriceClp: 9990, productLimit: null, advancedReports: true, active: true },
    ])
  })
})

describe('integridad en la BD (criterio 2)', () => {
  it('acepta datos válidos', async () => {
    const store = await seedStore()
    const product = await seedProduct(store.id)
    await prisma.inventory.create({ data: { productId: product.id, currentStock: 3, minimumStock: 1 } })
    const order = await seedOrder(store.id)
    await prisma.orderItem.create({
      data: { orderId: order.id, productId: product.id, quantity: 2, unitPriceClp: 5990, subtotalClp: 11980 },
    })
    expect(await prisma.orderItem.count()).toBe(1)
  })

  it('rechaza un precio negativo (RB-07)', async () => {
    const store = await seedStore()
    await expect(prisma.product.create({ data: { storeId: store.id, name: 'X', priceClp: -1 } })).rejects.toThrow(
      /productos_precio_chk/,
    )
  })

  it('rechaza una cantidad 0 en el detalle de venta', async () => {
    const store = await seedStore()
    const product = await seedProduct(store.id)
    const order = await seedOrder(store.id)
    await expect(
      prisma.orderItem.create({
        data: { orderId: order.id, productId: product.id, quantity: 0, unitPriceClp: 100, subtotalClp: 0 },
      }),
    ).rejects.toThrow(/detalle_cantidad_chk/)
  })

  it('rechaza un subtotal que no calza con cantidad × precio', async () => {
    const store = await seedStore()
    const product = await seedProduct(store.id)
    const order = await seedOrder(store.id)
    await expect(
      prisma.orderItem.create({
        data: { orderId: order.id, productId: product.id, quantity: 2, unitPriceClp: 100, subtotalClp: 150 },
      }),
    ).rejects.toThrow(/detalle_subtotal_chk/)
  })

  it('rechaza un estado de venta inválido (RB-04)', async () => {
    const store = await seedStore()
    await expect(
      prisma.order.create({
        data: { storeId: store.id, orderCode: 'ORD-9', customerName: 'Luis', channel: 'tienda', subtotalClp: 0, totalClp: 0, status: 'enviado' },
      }),
    ).rejects.toThrow(/ventas_estado_chk/)
  })

  it('rechaza un slug repetido (RB-06) y uno con formato inválido', async () => {
    await seedStore('pasteleria-ana')
    await expect(seedStore('pasteleria-ana')).rejects.toThrow(/slug/)
    await expect(seedStore('Pastelería Ana')).rejects.toThrow(/tiendas_slug_formato_chk/)
  })

  it('rechaza una segunda tienda para el mismo usuario (decisión 6)', async () => {
    const store = await seedStore()
    const plan = await prisma.plan.findUniqueOrThrow({ where: { code: 'gratuito' } })
    await expect(
      prisma.store.create({ data: { userId: store.userId, planId: plan.id, name: 'Otra', slug: 'otra' } }),
    ).rejects.toThrow(/usuario_id|userId/)
  })

  it('rechaza un admin de tienda sin consentimiento de privacidad (RB-08)', async () => {
    await expect(
      prisma.user.create({ data: { name: 'Sin consentimiento', email: 'sc@pyme.cl', passwordHash: 'hash' } }),
    ).rejects.toThrow(/usuarios_consentimiento_chk/)
  })

  it('rechaza stock negativo, puntaje NPS fuera de rango y pagos sin destino', async () => {
    const store = await seedStore()
    const product = await seedProduct(store.id)
    await expect(prisma.inventory.create({ data: { productId: product.id, currentStock: -1 } })).rejects.toThrow(
      /inventarios_stock_actual_chk/,
    )
    await expect(
      prisma.npsSurvey.create({ data: { storeId: store.id, userId: store.userId, score: 11 } }),
    ).rejects.toThrow(/encuestas_puntaje_chk/)
    await expect(
      prisma.payment.create({ data: { gateway: 'webpay', externalReference: 'tx-1', amountClp: 1000 } }),
    ).rejects.toThrow(/pagos_destino_chk/)
  })

  it('soporte (spec 4D-1): estados y categorías válidos, resuelto con respuesta y comentario NPS acotado', async () => {
    const store = await seedStore()
    const ticket = { storeId: store.id, userId: store.userId, subject: 'Ayuda con fotos', category: 'catalogo', description: 'No puedo subir fotos.', status: 'abierto' }
    await expect(prisma.supportTicket.create({ data: { ...ticket, status: 'cerrado' } })).rejects.toThrow(/tickets_soporte_estado_chk/)
    await expect(prisma.supportTicket.create({ data: { ...ticket, category: 'tecnico' } })).rejects.toThrow(/tickets_soporte_categoria_chk/)
    await expect(prisma.supportTicket.create({ data: { ...ticket, status: 'resuelto' } })).rejects.toThrow(/tickets_soporte_resuelto_chk/)
    await expect(prisma.supportTicket.create({ data: { ...ticket, status: 'resuelto', reply: 'Listo.' } })).resolves.toBeTruthy()
    await expect(
      prisma.npsSurvey.create({ data: { storeId: store.id, userId: store.userId, score: 8, comment: 'x'.repeat(501) } }),
    ).rejects.toThrow(/encuestas_nps_comentario_chk/)
  })

  it('pagos de suscripción (spec 4B-1): tienda con plan y meses de 1 a 12, estado anulado y 4 dígitos', async () => {
    const store = await seedStore()
    const plan = await prisma.plan.findUniqueOrThrow({ where: { code: 'emprendedor' } })
    const base = { gateway: 'webpay', amountClp: 9990, storeId: store.id, planId: plan.id }
    await expect(prisma.payment.create({ data: { ...base, externalReference: 'tx-sin-meses' } })).rejects.toThrow(
      /pagos_suscripcion_datos_chk/,
    )
    await expect(prisma.payment.create({ data: { ...base, externalReference: 'tx-13', months: 13 } })).rejects.toThrow(
      /pagos_meses_chk/,
    )
    await expect(
      prisma.payment.create({ data: { ...base, externalReference: 'tx-tarjeta', months: 1, cardLast4: '12a4' } }),
    ).rejects.toThrow(/pagos_ultimos_digitos_chk/)
    await expect(
      prisma.payment.create({ data: { ...base, externalReference: 'tx-estado', months: 1, status: 'devuelto' } }),
    ).rejects.toThrow(/pagos_estado_chk/)
    const ok = await prisma.payment.create({
      data: { ...base, externalReference: 'tx-ok', months: 3, status: 'anulado', cardLast4: '6623', buyOrder: 'DTP-1' },
    })
    expect(ok.status).toBe('anulado')
    await expect(
      prisma.payment.create({ data: { ...base, externalReference: 'tx-otra', months: 1, buyOrder: 'DTP-1' } }),
    ).rejects.toThrow()
  })

  it('borrar un producto con ventas está restringido; borrar uno sin ventas arrastra su inventario', async () => {
    const store = await seedStore()
    const sold = await seedProduct(store.id)
    const order = await seedOrder(store.id)
    await prisma.orderItem.create({
      data: { orderId: order.id, productId: sold.id, quantity: 1, unitPriceClp: 5990, subtotalClp: 5990 },
    })
    await expect(prisma.product.delete({ where: { id: sold.id } })).rejects.toThrow()

    const unsold = await seedProduct(store.id)
    await prisma.inventory.create({ data: { productId: unsold.id, currentStock: 1 } })
    await prisma.product.delete({ where: { id: unsold.id } })
    expect(await prisma.inventory.count({ where: { productId: unsold.id } })).toBe(0)
  })
})
