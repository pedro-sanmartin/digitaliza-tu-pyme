import { Router } from 'express'
import helmet from 'helmet'
import swaggerUi from 'swagger-ui-express'
import { buildOpenApiDocument } from './document.js'

/**
 * Swagger UI y el JSON de OpenAPI, montados solo en desarrollo (spec 0B-1, alcance 8).
 * La UI necesita sus propios scripts y estilos, así que relaja la CSP solo en estas rutas.
 */
export function docsRouter(): Router {
  const document = buildOpenApiDocument()
  const router = Router()

  router.use(
    helmet.contentSecurityPolicy({
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
      },
    }),
  )
  router.get('/openapi.json', (_req, res) => {
    res.json(document)
  })
  router.use(
    '/',
    swaggerUi.serve,
    swaggerUi.setup(document, {
      customSiteTitle: 'DigitalizaTuPyme API',
      // Sin validador en línea: el documento no se envía a validator.swagger.io.
      swaggerOptions: { validatorUrl: null },
    }),
  )

  return router
}
