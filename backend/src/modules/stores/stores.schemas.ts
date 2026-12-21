import { z } from 'zod'
import { SLUG_MAX } from './slug.js'

/** Contratos de `/api/v1/stores` (spec 1B-1). Los mismos esquemas generan el OpenAPI. */

/** Rubros del mockup P2 (código → etiqueta). */
export const STORE_CATEGORIES = {
  panaderia: 'Panadería y pastelería',
  alimentos: 'Alimentos y abarrotes',
  ropa: 'Ropa y accesorios',
  artesania: 'Artesanía y regalos',
  belleza: 'Belleza y cuidado personal',
  servicios: 'Servicios locales',
  otro: 'Otro rubro',
} as const
export type StoreCategory = keyof typeof STORE_CATEGORIES
const CATEGORY_CODES = Object.keys(STORE_CATEGORIES) as [StoreCategory, ...StoreCategory[]]

/** Métodos de pago del paso 4 (D-22, decisión 3); el CHECK de la BD acepta los mismos. */
export const PAYMENT_METHODS = ['efectivo', 'transferencia', 'a_coordinar'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

export const ONBOARDING_STATUSES = ['paso_1', 'paso_2', 'paso_3', 'paso_4', 'completo'] as const
export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number]

/**
 * WhatsApp chileno (mockup P2: "+56 9 1234 5678"). Acepta espacios, guiones y el prefijo +56 o 56;
 * se guarda como `+569XXXXXXXX`.
 */
export function normalizeWhatsapp(value: string): string | null {
  const digits = value.replace(/[\s().-]/g, '').replace(/^\+?56/, '')
  return /^9\d{8}$/.test(digits) ? `+56${digits}` : null
}

const NameSchema = z
  .string({ error: 'Ingresa el nombre de tu negocio.' })
  .trim()
  .min(2, 'Ingresa el nombre de tu negocio.')
  .max(140, 'El nombre es demasiado largo (máximo 140 caracteres).')

const CategorySchema = z.enum(CATEGORY_CODES, { error: 'Selecciona un rubro.' })

const WhatsappSchema = z
  .string({ error: 'Ingresa tu teléfono de WhatsApp.' })
  .transform((value, ctx) => {
    const phone = normalizeWhatsapp(value)
    if (!phone) {
      ctx.addIssue({ code: 'custom', message: 'Ingresa un celular chileno de 9 dígitos que empiece con 9.' })
      return z.NEVER
    }
    return phone
  })
  .meta({ example: '9 1234 5678', description: 'Celular chileno; se guarda como +569XXXXXXXX.' })

const CompleteSchema = z
  .boolean({ error: 'Debe ser verdadero o falso.' })
  .default(true)
  .meta({ description: '`true` = Continuar (avanza al siguiente paso); `false` = Guardar y continuar después.' })

const HexColorSchema = z
  .string({ error: 'Elige un color.' })
  .regex(/^#[0-9a-fA-F]{6}$/, 'Usa un color en formato #RRGGBB.')
  .transform((value) => value.toUpperCase())
  .nullable()

export const CreateStoreBodySchema = z
  .strictObject({ name: NameSchema, category: CategorySchema, whatsapp: WhatsappSchema, complete: CompleteSchema })
  .meta({ id: 'CreateStoreBody', description: 'Paso 1 del onboarding: crea la tienda.' })

export const OnboardingStep1BodySchema = z
  .strictObject({ name: NameSchema, category: CategorySchema, whatsapp: WhatsappSchema, complete: CompleteSchema })
  .meta({ id: 'OnboardingStep1Body' })

export const OnboardingStep2BodySchema = z
  .strictObject({
    primaryColor: HexColorSchema.optional(),
    secondaryColor: HexColorSchema.optional(),
    complete: CompleteSchema,
  })
  .meta({ id: 'OnboardingStep2Body', description: 'Colores opcionales; el paso se puede completar sin datos.' })

export const OnboardingStep3BodySchema = z
  .strictObject({ complete: CompleteSchema })
  .meta({ id: 'OnboardingStep3Body', description: 'Completarlo exige al menos 1 producto (D-22).' })

export const OnboardingStep4BodySchema = z
  .strictObject({
    paymentMethods: z
      .array(z.enum(PAYMENT_METHODS, { error: 'Método de pago no válido.' }), { error: 'Elige cómo recibes pagos.' })
      .max(PAYMENT_METHODS.length)
      .transform((methods) => PAYMENT_METHODS.filter((method) => methods.includes(method)))
      .optional(),
    complete: CompleteSchema,
  })
  .meta({ id: 'OnboardingStep4Body', description: 'Completarlo exige al menos un método de pago.' })

export const OnboardingStepParamSchema = z.object({
  step: z.coerce
    .number({ error: 'El paso debe ser un número del 1 al 4.' })
    .int('El paso debe ser un número del 1 al 4.')
    .min(1, 'El paso debe ser un número del 1 al 4.')
    .max(4, 'El paso debe ser un número del 1 al 4.'),
})

export const SlugAvailabilityQuerySchema = z.strictObject({
  slug: z
    .string({ error: 'Indica el enlace que quieres revisar.' })
    .trim()
    .toLowerCase()
    .max(SLUG_MAX + 20, 'El enlace es demasiado largo.')
    .meta({ example: 'panaderia-dona-rosa' }),
})

export const SlugAvailabilitySchema = z
  .object({
    slug: z.string(),
    available: z.boolean(),
    suggestion: z.string().optional().meta({ description: 'Alternativa libre si el enlace está ocupado.' }),
  })
  .meta({ id: 'SlugAvailability' })

/** Editar la tienda desde "Mi cuenta" (spec 4D-1, decisión 1): mismas reglas del onboarding; el slug no cambia. */
export const UpdateStoreBodySchema = z
  .strictObject({
    name: NameSchema,
    category: CategorySchema,
    whatsapp: WhatsappSchema,
    paymentMethods: z
      .array(z.enum(PAYMENT_METHODS, { error: 'Método de pago no válido.' }), { error: 'Elige cómo recibes pagos.' })
      .min(1, 'Elige al menos una forma de recibir pagos.')
      .max(PAYMENT_METHODS.length)
      .refine((methods) => new Set(methods).size === methods.length, 'No repitas formas de pago.'),
  })
  .meta({ id: 'UpdateStoreBody', description: 'Datos de la tienda editables desde Mi cuenta.' })
export type UpdateStoreBody = z.infer<typeof UpdateStoreBodySchema>

export const StoreSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    slug: z.string().meta({ example: 'panaderia-dona-rosa' }),
    category: z.object({ code: z.enum(CATEGORY_CODES), label: z.string() }).nullable(),
    whatsapp: z.string().nullable().meta({ example: '+56912345678' }),
    primaryColor: z.string().nullable(),
    secondaryColor: z.string().nullable(),
    paymentMethods: z.array(z.enum(PAYMENT_METHODS)),
    plan: z.object({ code: z.string(), name: z.string(), productLimit: z.number().int().nullable() }),
    products: z.object({ total: z.number().int(), published: z.number().int() }),
    onboardingStatus: z.enum(ONBOARDING_STATUSES),
    onboardingStep: z
      .number()
      .int()
      .nullable()
      .meta({ description: 'Paso pendiente (1–4) o `null` si el onboarding está completo.' }),
    activated: z.boolean().meta({ description: 'D-22: onboarding completo y al menos 1 producto publicado.' }),
  })
  .meta({ id: 'Store' })

export const StoreResponseSchema = z.object({ store: StoreSchema }).meta({ id: 'StoreResponse' })

export type CreateStoreBody = z.infer<typeof CreateStoreBodySchema>
export type OnboardingStep1Body = z.infer<typeof OnboardingStep1BodySchema>
export type OnboardingStep2Body = z.infer<typeof OnboardingStep2BodySchema>
export type OnboardingStep4Body = z.infer<typeof OnboardingStep4BodySchema>
export type StoreDto = z.infer<typeof StoreSchema>
export type SlugAvailability = z.infer<typeof SlugAvailabilitySchema>
