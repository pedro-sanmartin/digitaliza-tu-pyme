import { z } from 'zod'

/** Contratos de `/api/v1/account` (spec 4D-1): editar mis datos, descargarlos y eliminar la cuenta. */

export const UpdateAccountBodySchema = z
  .strictObject({
    name: z
      .string({ error: 'Ingresa tu nombre.' })
      .trim()
      .min(2, 'Ingresa tu nombre.')
      .max(120, 'El nombre es demasiado largo (máximo 120 caracteres).'),
  })
  .meta({ id: 'UpdateAccountBody' })
export type UpdateAccountBody = z.infer<typeof UpdateAccountBodySchema>

/** Palabra que la persona escribe para confirmar (decisión 4). */
export const DELETE_CONFIRMATION = 'ELIMINAR'

export const DeleteAccountBodySchema = z
  .strictObject({
    password: z.string({ error: 'Ingresa tu contraseña.' }).min(1, 'Ingresa tu contraseña.').max(200),
    confirmation: z
      .string({ error: `Escribe ${DELETE_CONFIRMATION} para confirmar.` })
      .refine((value) => value.trim().toUpperCase() === DELETE_CONFIRMATION, `Escribe ${DELETE_CONFIRMATION} para confirmar.`),
  })
  .meta({ id: 'DeleteAccountBody', description: 'Contraseña actual y la palabra ELIMINAR.' })
export type DeleteAccountBody = z.infer<typeof DeleteAccountBodySchema>

export const AccountExportSchema = z
  .object({
    exportedAt: z.iso.datetime(),
    user: z.record(z.string(), z.unknown()),
    store: z.record(z.string(), z.unknown()).nullable(),
    categories: z.array(z.record(z.string(), z.unknown())),
    products: z.array(z.record(z.string(), z.unknown())),
    orders: z.array(z.record(z.string(), z.unknown())),
    subscriptions: z.array(z.record(z.string(), z.unknown())),
    payments: z.array(z.record(z.string(), z.unknown())),
    supportTickets: z.array(z.record(z.string(), z.unknown())),
    npsSurveys: z.array(z.record(z.string(), z.unknown())),
  })
  .meta({ id: 'AccountExport', description: 'Todos los datos de la cuenta y su tienda (Ley 19.628), sin la contraseña.' })
export type AccountExport = z.infer<typeof AccountExportSchema>
