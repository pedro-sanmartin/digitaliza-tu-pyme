import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi'
import { z } from 'zod'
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
