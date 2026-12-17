import { z } from 'zod'
import { ROLES } from '../../shared/auth/access-token.js'
import { passwordPolicyError } from './password-policy.js'

/** Contratos de `/api/v1/auth` (spec 0C-1). Los mismos esquemas generan el OpenAPI. */

const EmailSchema = z
  .string({ error: 'Ingresa tu correo.' })
  .trim()
  .toLowerCase()
  .max(150, 'El correo es demasiado largo.')
  .pipe(z.email('Ingresa un correo válido.'))

const hasStringPassword = (value: unknown): boolean =>
  typeof value === 'object' && value !== null && typeof (value as { password?: unknown }).password === 'string'

export const RegisterBodySchema = z
  .object({
    name: z
      .string({ error: 'Ingresa tu nombre.' })
      .trim()
      .min(2, 'Ingresa tu nombre.')
      .max(120, 'El nombre es demasiado largo.'),
    email: EmailSchema,
    password: z.string({ error: 'Ingresa una contraseña.' }).max(1_024, 'Es demasiado larga.'),
    acceptPrivacy: z.literal(true, { error: 'Debes aceptar los Términos y la Política de privacidad.' }),
  })
  // `when`: la política se revisa aunque falle otro campo, para mostrar todos los errores juntos.
  .superRefine(
    (body, ctx) => {
      const email = typeof body.email === 'string' ? body.email : ''
      const problem = passwordPolicyError(body.password, email)
      if (problem) ctx.addIssue({ code: 'custom', path: ['password'], message: problem })
    },
    { when: (payload) => hasStringPassword(payload.value) },
  )
  .meta({ id: 'RegisterBody' })

export const LoginBodySchema = z
  .object({
    email: EmailSchema,
    password: z.string({ error: 'Ingresa tu contraseña.' }).min(1, 'Ingresa tu contraseña.').max(1_024, 'Es demasiado larga.'),
  })
  .meta({ id: 'LoginBody' })

export const UserSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    email: z.email(),
    role: z.enum(ROLES),
  })
  .meta({ id: 'User', description: 'Usuario sin datos sensibles.' })

export const AuthResponseSchema = z
  .object({
    accessToken: z.string().meta({ description: 'JWT HS256; guardarlo solo en memoria.' }),
    expiresIn: z.number().int().meta({ description: 'Segundos de vida del access token.', example: 900 }),
    user: UserSchema,
  })
  .meta({ id: 'AuthResponse' })

export const MeResponseSchema = z.object({ user: UserSchema }).meta({ id: 'MeResponse' })

export type RegisterBody = z.infer<typeof RegisterBodySchema>
export type LoginBody = z.infer<typeof LoginBodySchema>
export type UserDto = z.infer<typeof UserSchema>
export type AuthResponse = z.infer<typeof AuthResponseSchema>
