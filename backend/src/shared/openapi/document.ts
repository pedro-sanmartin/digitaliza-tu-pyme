import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi'
import { z } from 'zod'
import {
  AuthResponseSchema,
  LoginBodySchema,
  MeResponseSchema,
  RegisterBodySchema,
} from '../../modules/auth/auth.schemas.js'
import { HealthLiveSchema, HealthReadySchema } from '../../modules/health/health.schemas.js'
import { PROBLEM_CONTENT_TYPE } from '../http/problem.js'

/** Documento OpenAPI generado desde los esquemas zod (decisión 5.a de la spec 0B-1). */

export const ProblemSchema = z
  .object({
    type: z.string().meta({ example: 'about:blank' }),
    title: z.string().meta({ example: 'Datos inválidos' }),
    status: z.number().int().meta({ example: 422 }),
    detail: z.string().optional(),
    instance: z.string().meta({ example: '/api/v1/recurso' }),
    correlationId: z.string().meta({ example: '6f1c2b8e-4d3a-4f6b-9a7e-1c2d3e4f5a6b' }),
    errors: z
      .array(z.object({ path: z.string(), message: z.string(), code: z.string() }))
      .optional()
      .meta({ description: 'Solo en 422: un elemento por campo inválido.' }),
  })
  .meta({ id: 'Problem', description: 'Error RFC 7807 (application/problem+json).' })

const problemResponse = (description: string) => ({
  description,
  content: { [PROBLEM_CONTENT_TYPE]: { schema: ProblemSchema } },
})

export function buildOpenApiDocument(): ReturnType<OpenApiGeneratorV31['generateDocument']> {
  const registry = new OpenAPIRegistry()

  registry.registerPath({
    method: 'get',
    path: '/health/live',
    tags: ['health'],
    summary: 'El proceso responde (no consulta la BD).',
    responses: {
      200: { description: 'Vivo', content: { 'application/json': { schema: HealthLiveSchema } } },
      429: problemResponse('Límite de solicitudes superado'),
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/health/ready',
    tags: ['health'],
    summary: 'El proceso y la base de datos responden (SELECT 1 en menos de 2 s).',
    responses: {
      200: { description: 'Listo', content: { 'application/json': { schema: HealthReadySchema } } },
      429: problemResponse('Límite de solicitudes superado'),
      503: problemResponse('La base de datos no está disponible'),
    },
  })

  registerAuthPaths(registry)

  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'DigitalizaTuPyme API',
      version: '0.1.0',
      description: 'API de DigitalizaTuPyme. Los errores siguen RFC 7807 (`application/problem+json`).',
    },
    servers: [{ url: '/' }],
  })
}

const REFRESH_COOKIE_HEADER = {
  'Set-Cookie': {
    description: 'Refresh token `dtp_refresh` (HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth).',
    schema: { type: 'string' as const },
  },
}

const authJson = (description: string) => ({
  description,
  headers: REFRESH_COOKIE_HEADER,
  content: { 'application/json': { schema: AuthResponseSchema } },
})

/** Endpoints de `/api/v1/auth` (spec 0C-1). */
function registerAuthPaths(registry: OpenAPIRegistry): void {
  const bearer = registry.registerComponent('securitySchemes', 'bearerAuth', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
  })
  registry.registerComponent('securitySchemes', 'refreshCookie', {
    type: 'apiKey',
    in: 'cookie',
    name: 'dtp_refresh',
  })

  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/register',
    tags: ['auth'],
    summary: 'Crea una cuenta de emprendedor (RB-08) y deja la sesión iniciada.',
    request: { body: { content: { 'application/json': { schema: RegisterBodySchema } } } },
    responses: {
      201: authJson('Cuenta creada'),
      409: problemResponse('Ya existe una cuenta con ese correo'),
      422: problemResponse('Datos inválidos o contraseña fuera de política'),
      429: problemResponse('Límite de registros superado'),
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/login',
    tags: ['auth'],
    summary: 'Inicia sesión con correo y contraseña.',
    request: { body: { content: { 'application/json': { schema: LoginBodySchema } } } },
    responses: {
      200: authJson('Sesión iniciada'),
      401: problemResponse('Correo o contraseña incorrectos'),
      422: problemResponse('Datos inválidos'),
      429: problemResponse('Demasiados intentos (incluye `Retry-After`)'),
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/refresh',
    tags: ['auth'],
    summary: 'Renueva el access token y rota el refresh token. Exige `Origin` del frontend.',
    security: [{ refreshCookie: [] }],
    responses: {
      200: authJson('Sesión renovada'),
      401: problemResponse('Sesión vencida, revocada o reutilizada'),
      403: problemResponse('Origen no permitido'),
      429: problemResponse('Límite de solicitudes superado'),
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/api/v1/auth/logout',
    tags: ['auth'],
    summary: 'Cierra la sesión actual y borra la cookie. Exige `Origin` del frontend.',
    security: [{ refreshCookie: [] }],
    responses: {
      204: { description: 'Sesión cerrada (también sin cookie)' },
      403: problemResponse('Origen no permitido'),
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/api/v1/auth/me',
    tags: ['auth'],
    summary: 'Datos del usuario autenticado.',
    security: [{ [bearer.name]: [] }],
    responses: {
      200: { description: 'Usuario', content: { 'application/json': { schema: MeResponseSchema } } },
      401: problemResponse('Sin sesión o token inválido'),
    },
  })
}
