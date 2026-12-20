import { describe, expect, it } from 'vitest'
import { StorefrontOrderBodySchema, StorefrontParamSchema } from '../../src/modules/storefront/storefront.schemas.js'

/** Spec 3B-1: cuerpo del pedido web y formato del slug. */

const PRODUCT = '11111111-1111-4111-8111-111111111111'

const messages = (result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}: ${issue.message}`)

const valid = { customerName: '  Juan Pérez ', customerPhone: '9 8765 4321', items: [{ productId: PRODUCT, quantity: 2 }] }

describe('pedido de la vitrina (decisión 3)', () => {
  it('nombre y celular obligatorios; el correo es opcional y el celular se normaliza', () => {
    const parsed = StorefrontOrderBodySchema.parse(valid)
    expect(parsed).toEqual({
      customerName: 'Juan Pérez',
      customerPhone: '+56987654321',
      customerEmail: null,
      items: [{ productId: PRODUCT, quantity: 2 }],
    })
    expect(StorefrontOrderBodySchema.parse({ ...valid, customerEmail: ' Juan@Correo.CL ' }).customerEmail).toBe('juan@correo.cl')
  })

  it('sin celular, con uno no válido o sin nombre explica cada campo', () => {
    expect(messages(StorefrontOrderBodySchema.safeParse({ ...valid, customerPhone: '' }))).toEqual(['customerPhone: Ingresa tu celular.'])
    expect(messages(StorefrontOrderBodySchema.safeParse({ ...valid, customerPhone: undefined }))).toEqual([
      'customerPhone: Ingresa tu celular.',
    ])
    expect(messages(StorefrontOrderBodySchema.safeParse({ ...valid, customerPhone: '2 2345 6789' }))).toEqual([
      'customerPhone: Ingresa un celular chileno de 9 dígitos que empiece con 9.',
    ])
    expect(messages(StorefrontOrderBodySchema.safeParse({ ...valid, customerName: ' ' }))).toEqual(['customerName: Ingresa tu nombre.'])
  })

  it('rechaza campos de más (el canal, el estado o el total no los elige el cliente)', () => {
    for (const extra of [{ channel: 'whatsapp' }, { status: 'entregado' }, { totalClp: 1 }]) {
      expect(StorefrontOrderBodySchema.safeParse({ ...valid, ...extra }).success).toBe(false)
    }
  })

  it('el campo trampa vacío se acepta (la pantalla lo manda así)', () => {
    expect(StorefrontOrderBodySchema.safeParse({ ...valid, website: '' }).success).toBe(true)
  })

  it('mismas reglas de líneas que el pedido manual', () => {
    expect(messages(StorefrontOrderBodySchema.safeParse({ ...valid, items: [] }))).toEqual(['items: Agrega al menos un producto.'])
    expect(
      messages(
        StorefrontOrderBodySchema.safeParse({
          ...valid,
          items: [
            { productId: PRODUCT, quantity: 1 },
            { productId: PRODUCT, quantity: 0 },
          ],
        }),
      ),
    ).toEqual(['items.1.quantity: La cantidad debe ser al menos 1.', 'items.1.productId: Este producto ya está en el pedido.'])
  })
})

describe('slug de la vitrina (RB-06)', () => {
  it('acepta el formato del enlace y rechaza el resto', () => {
    expect(StorefrontParamSchema.safeParse({ slug: 'panaderia-dona-rosa' }).success).toBe(true)
    for (const slug of ['Panaderia', 'pa', 'con espacio', '-guion', 'a'.repeat(61), 'doña-rosa']) {
      expect(StorefrontParamSchema.safeParse({ slug }).success).toBe(false)
    }
  })
})
