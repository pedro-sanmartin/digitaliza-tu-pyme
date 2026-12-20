import { z } from 'zod'
import { CustomerEmailSchema, OrderItemsSchema } from '../orders/orders.schemas.js'
import { SLUG_FORMAT, SLUG_MAX, SLUG_MIN } from '../stores/slug.js'
import { PAYMENT_METHODS, STORE_CATEGORIES, normalizeWhatsapp } from '../stores/stores.schemas.js'

/** Contratos públicos de `/api/v1/storefront` (spec 3B-1, D-09). Los mismos esquemas generan el OpenAPI. */

/** Mismo formato que RB-06; uno que no lo cumple se responde como tienda inexistente (404). */
export const StorefrontParamSchema = z.object({
  slug: z.string().min(SLUG_MIN).max(SLUG_MAX).regex(SLUG_FORMAT).meta({ example: 'panaderia-dona-rosa' }),
})

/** Nombre del campo trampa (decisión 4): la pantalla lo esconde; solo un bot lo llena. */
export const TRAP_FIELD = 'website'

const CustomerPhoneSchema = z
  .string({ error: 'Ingresa tu celular.' })
  .trim()
  .transform((value, ctx) => {
    if (value === '') {
      ctx.addIssue({ code: 'custom', message: 'Ingresa tu celular.' })
      return z.NEVER
    }
    const phone = normalizeWhatsapp(value)
    if (!phone) {
      ctx.addIssue({ code: 'custom', message: 'Ingresa un celular chileno de 9 dígitos que empiece con 9.' })
      return z.NEVER
    }
    return phone
  })
  .meta({ example: '9 8765 4321', description: 'Obligatorio (decisión 3); se guarda como +569XXXXXXXX.' })

export const StorefrontOrderBodySchema = z
  .strictObject({
    customerName: z
      .string({ error: 'Ingresa tu nombre.' })
      .trim()
      .min(2, 'Ingresa tu nombre.')
      .max(140, 'El nombre es demasiado largo (máximo 140 caracteres).')
      .meta({ example: 'Juan Pérez' }),
    customerPhone: CustomerPhoneSchema,
    customerEmail: CustomerEmailSchema.meta({ description: 'Opcional.' }),
    items: OrderItemsSchema,
    [TRAP_FIELD]: z
      .string()
      .max(200)
      .optional()
      .meta({ description: 'Campo trampa (decisión 4): debe llegar vacío u omitido; con texto responde 400.' }),
  })
  .meta({ id: 'StorefrontOrderBody', description: 'Pedido web sin cuenta: parte como Nuevo, con canal `web`.' })
export type StorefrontOrderBody = z.infer<typeof StorefrontOrderBodySchema>

const CATEGORY_CODES = Object.keys(STORE_CATEGORIES) as [keyof typeof STORE_CATEGORIES, ...(keyof typeof STORE_CATEGORIES)[]]

const PublicStoreSchema = z.object({
  name: z.string(),
  slug: z.string(),
  category: z.object({ code: z.enum(CATEGORY_CODES), label: z.string() }).nullable(),
  description: z.string().nullable(),
  logoUrl: z.string().nullable(),
  primaryColor: z.string().nullable(),
  secondaryColor: z.string().nullable(),
  whatsapp: z.string().nullable().meta({ example: '+56912345678', description: 'Para el aviso por WhatsApp (decisión 5).' }),
  paymentMethods: z.array(z.enum(PAYMENT_METHODS)),
})

export const StorefrontSchema = z
  .object({
    store: PublicStoreSchema,
    categories: z
      .array(z.object({ id: z.number().int(), name: z.string() }))
      .meta({ description: 'Solo las que tienen productos publicados, por nombre.' }),
    products: z
      .array(
        z.object({
          id: z.uuid(),
          name: z.string(),
          description: z.string().nullable(),
          priceClp: z.number().int(),
          imageUrl: z.string().nullable(),
          categoryId: z.number().int().nullable(),
          available: z.boolean().meta({ description: 'Hay stock; un agotado se muestra pero no se puede pedir.' }),
        }),
      )
      .meta({ description: 'Solo los publicados, por nombre. Sin stock exacto ni SKU.' }),
  })
  .meta({ id: 'Storefront' })

export const StorefrontOrderSchema = z
  .object({
    order: z.object({
      orderCode: z.string().meta({ example: '#0294' }),
      createdAt: z.iso.datetime(),
      customerName: z.string(),
      lines: z.array(
        z.object({
          name: z.string(),
          quantity: z.number().int(),
          unitPriceClp: z.number().int(),
          subtotalClp: z.number().int(),
        }),
      ),
      totalClp: z.number().int(),
    }),
    store: PublicStoreSchema.pick({ name: true, slug: true, whatsapp: true, paymentMethods: true }),
  })
  .meta({ id: 'StorefrontOrder', description: 'Lo que muestra la confirmación (decisión 5); sin el id del pedido.' })

export type StorefrontDto = z.infer<typeof StorefrontSchema>
export type PublicStoreDto = z.infer<typeof PublicStoreSchema>
export type StorefrontOrderDto = z.infer<typeof StorefrontOrderSchema>
