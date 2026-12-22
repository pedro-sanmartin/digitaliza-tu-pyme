import express, { Router, type Express } from 'express'
import type { Logger } from 'pino'
import type { Env } from './config/env.js'
import type { PrismaClient } from './generated/prisma/client.js'
import { authRouter, type AuthRateLimits } from './modules/auth/auth.routes.js'
import { AuthService } from './modules/auth/auth.service.js'
import { dashboardRouter } from './modules/dashboard/dashboard.routes.js'
import { DashboardService } from './modules/dashboard/dashboard.service.js'
import { categoriesRouter } from './modules/categories/categories.routes.js'
import { CategoriesService } from './modules/categories/categories.service.js'
import { healthRouter } from './modules/health/health.routes.js'
import { inventoryRouter } from './modules/inventory/inventory.routes.js'
import { InventoryService } from './modules/inventory/inventory.service.js'
import { ordersRouter } from './modules/orders/orders.routes.js'
import { OrdersService } from './modules/orders/orders.service.js'
import { productsRouter } from './modules/products/products.routes.js'
import { ProductsService } from './modules/products/products.service.js'
import { plansRouter, subscriptionsRouter } from './modules/plans/plans.routes.js'
import { PlansService } from './modules/plans/plans.service.js'
import { accountRouter } from './modules/account/account.routes.js'
import { AccountService } from './modules/account/account.service.js'
import { adminRouter, npsRouter, supportRouter } from './modules/support/support.routes.js'
import { SupportService } from './modules/support/support.service.js'
import { DemoMercadoPagoGateway } from './modules/payments/demo-mercadopago.js'
import { FakeWebpayGateway } from './modules/payments/fake-webpay.js'
import { MercadoPagoSdkGateway, type MercadoPagoGateway } from './modules/payments/mercadopago-gateway.js'
import { MercadoPagoService } from './modules/payments/mercadopago.service.js'
import { paymentsRouter } from './modules/payments/payments.routes.js'
import { PaymentsService } from './modules/payments/payments.service.js'
import { INTEGRATION_CREDENTIALS, TransbankGateway, type WebpayGateway } from './modules/payments/webpay-gateway.js'
import { reportsRouter } from './modules/reports/reports.routes.js'
import { ReportsService } from './modules/reports/reports.service.js'
import { storefrontRouter } from './modules/storefront/storefront.routes.js'
import { StorefrontService } from './modules/storefront/storefront.service.js'
import { storesRouter } from './modules/stores/stores.routes.js'
import { StoresService } from './modules/stores/stores.service.js'
import { uploadsRouter } from './modules/uploads/uploads.routes.js'
import { UploadsService } from './modules/uploads/uploads.service.js'
import type { DatabasePing } from './modules/health/health.service.js'
import { requireAuth } from './shared/auth/require-auth.js'
import { systemClock, type Clock } from './shared/clock.js'
import type { ImageStorage } from './shared/images/image-storage.js'
import { correlationId } from './shared/middleware/correlation-id.js'
import { errorHandler, notFound } from './shared/middleware/errors.js'
import type { ErrorReporter } from './shared/observability/error-reporter.js'
import { requestLogger } from './shared/middleware/request-logger.js'
import { baseRateLimit, corsFor, securityHeaders, type RateLimitOptions } from './shared/middleware/security.js'
import { docsRouter } from './shared/openapi/docs-router.js'

export type AppEnv = Pick<
  Env,
  | 'NODE_ENV'
  | 'TRUST_PROXY'
  | 'CORS_ORIGIN'
  | 'APP_ORIGIN'
  | 'JWT_SECRET'
  | 'JWT_REFRESH_SECRET'
  | 'JWT_ACCESS_EXPIRATION'
  | 'JWT_REFRESH_EXPIRATION'
  | 'BCRYPT_ROUNDS'
  | 'API_PUBLIC_URL'
  | 'WEBPAY_COMMERCE_CODE'
  | 'WEBPAY_API_KEY'
  | 'MERCADOPAGO_ACCESS_TOKEN'
  | 'MERCADOPAGO_WEBHOOK_SECRET'
>

export interface AppDeps {
  env: AppEnv
  logger: Logger
  prisma: PrismaClient
  /** Consulta mínima a la BD para `/health/ready` (por defecto `SELECT 1` con Prisma). */
  pingDatabase?: DatabasePing
  clock?: Clock
  rateLimit?: RateLimitOptions
  authRateLimits?: AuthRateLimits
  /** Pedidos web por IP en la vitrina (spec 3B-1, decisión 4); por defecto 10 por hora. */
  storefrontOrderRateLimit?: RateLimitOptions
  /** Fotos en Cloudinary (spec 2A-1); `null` u omitido = sin configurar (503 al subir). */
  images?: ImageStorage | null
  /** WebPay Plus (spec 4B-1); por defecto Transbank (integración), o la simulada con `NODE_ENV=test`. */
  webpay?: WebpayGateway
  /** Mercado Pago (spec 4C-1); por defecto el SDK con `MERCADOPAGO_ACCESS_TOKEN`, o la de demostración. */
  mercadoPago?: MercadoPagoGateway
  /** Errores 500 hacia Sentry (spec 5B-1); omitido = sin reporte externo. */
  reportError?: ErrorReporter
  /** Solo pruebas: monta rutas en `/api/v1` antes del 404. */
  mountApiRoutes?: (api: Router, helpers: { requireAuth: ReturnType<typeof requireAuth> }) => void
}

/** Transbank en integración (credenciales del entorno o las públicas); con `NODE_ENV=test`, la simulada. */
export function defaultWebpay(env: AppEnv, apiPublicUrl: string): WebpayGateway {
  if (env.NODE_ENV === 'test') return new FakeWebpayGateway(apiPublicUrl, env.NODE_ENV)
  return new TransbankGateway(
    env.WEBPAY_COMMERCE_CODE && env.WEBPAY_API_KEY
      ? { commerceCode: env.WEBPAY_COMMERCE_CODE, apiKey: env.WEBPAY_API_KEY }
      : INTEGRATION_CREDENTIALS,
  )
}

/** Con `MERCADOPAGO_ACCESS_TOKEN`, el SDK (sandbox); sin él, la pasarela de demostración (spec 4C-1, decisión 1). */
export function defaultMercadoPago(env: AppEnv, apiPublicUrl: string): MercadoPagoGateway {
  return env.MERCADOPAGO_ACCESS_TOKEN
    ? new MercadoPagoSdkGateway(env.MERCADOPAGO_ACCESS_TOKEN)
    : new DemoMercadoPagoGateway(apiPublicUrl)
}

/** Arma la aplicación sin escuchar un puerto (testeable con Supertest). Orden de la spec 0B-1, alcance 6. */
export function createApp(deps: AppDeps): Express {
  const { env, logger, prisma } = deps
  const clock = deps.clock ?? systemClock
  const images = deps.images ?? null
  const app = express()

  app.disable('x-powered-by')
  app.set('trust proxy', env.TRUST_PROXY)
  app.set('query parser', 'simple')

  app.use(correlationId())
  app.use(requestLogger(logger))
  app.use(securityHeaders())
  const cors = corsFor(env.CORS_ORIGIN)
  if (cors) app.use(cors)
  app.use(express.json({ limit: '1mb' }))
  app.use(baseRateLimit(deps.rateLimit))

  app.use('/health', healthRouter(deps.pingDatabase ?? (() => prisma.$queryRaw`SELECT 1`)))

  const authService = new AuthService(
    prisma,
    {
      accessSecret: env.JWT_SECRET,
      refreshSecret: env.JWT_REFRESH_SECRET,
      accessTtlSeconds: env.JWT_ACCESS_EXPIRATION,
      refreshTtlSeconds: env.JWT_REFRESH_EXPIRATION,
      bcryptRounds: env.BCRYPT_ROUNDS,
    },
    clock,
  )
  const authenticated = requireAuth({
    secret: env.JWT_SECRET,
    clock,
    isActiveUser: (userId) => authService.isActiveUser(userId),
  })

  const api = Router()
  if (env.NODE_ENV === 'development') api.use('/docs', docsRouter())
  api.use(
    '/auth',
    authRouter({
      service: authService,
      requireAuth: authenticated,
      appOrigin: env.APP_ORIGIN,
      refreshTtlSeconds: env.JWT_REFRESH_EXPIRATION,
      ...(deps.authRateLimits && { rateLimits: deps.authRateLimits }),
    }),
  )
  api.use('/stores', storesRouter({ service: new StoresService(prisma, clock), requireAuth: authenticated }))
  api.use(
    '/products',
    productsRouter({ service: new ProductsService({ db: prisma, clock, logger, images }), requireAuth: authenticated }),
  )
  api.use('/inventory', inventoryRouter({ service: new InventoryService({ db: prisma, clock }), requireAuth: authenticated }))
  api.use('/orders', ordersRouter({ service: new OrdersService({ db: prisma, clock }), requireAuth: authenticated }))
  api.use('/dashboard', dashboardRouter({ service: new DashboardService({ db: prisma, clock }), requireAuth: authenticated }))
  api.use('/reports', reportsRouter({ service: new ReportsService({ db: prisma, clock }), requireAuth: authenticated }))
  const plans = new PlansService({ db: prisma, clock })
  api.use('/subscriptions', subscriptionsRouter({ service: plans, requireAuth: authenticated }))
  const apiPublicUrl = (env.API_PUBLIC_URL ?? env.APP_ORIGIN).replace(/\/+$/, '')
  const webpay = deps.webpay ?? defaultWebpay(env, apiPublicUrl)
  const mercadoPago = deps.mercadoPago ?? defaultMercadoPago(env, apiPublicUrl)
  api.use(
    '/payments',
    paymentsRouter({
      service: new PaymentsService({
        db: prisma,
        clock,
        logger,
        gateway: webpay,
        plans,
        returnUrl: `${apiPublicUrl}/api/v1/payments/webpay/return`,
      }),
      requireAuth: authenticated,
      gateway: webpay,
      mercadoPago: new MercadoPagoService({
        db: prisma,
        clock,
        logger,
        gateway: mercadoPago,
        plans,
        returnUrl: `${apiPublicUrl}/api/v1/payments/mercadopago/return`,
        // Mercado Pago solo notifica a URLs públicas https (en local no hay; se verifica en 5B-1).
        notificationUrl: apiPublicUrl.startsWith('https://') ? `${apiPublicUrl}/api/v1/payments/mercadopago/webhook` : null,
        webhookSecret: env.MERCADOPAGO_WEBHOOK_SECRET ?? null,
      }),
      mercadoPagoGateway: mercadoPago,
      appOrigin: env.APP_ORIGIN,
    }),
  )
  // Mi cuenta, soporte, NPS y bandeja de admin_plataforma (spec 4D-1).
  api.use('/account', accountRouter({ service: new AccountService(prisma, clock), requireAuth: authenticated }))
  const support = new SupportService(prisma, clock)
  api.use('/support', supportRouter({ service: support, requireAuth: authenticated }))
  api.use('/nps', npsRouter({ service: support, requireAuth: authenticated }))
  api.use('/admin', adminRouter({ service: support, requireAuth: authenticated }))
  // Públicos (STACK §7, D-09): sin requireAuth.
  api.use('/plans', plansRouter({ service: plans }))
  api.use(
    '/storefront',
    storefrontRouter({
      service: new StorefrontService({ db: prisma, clock }),
      ...(deps.storefrontOrderRateLimit && { orderRateLimit: deps.storefrontOrderRateLimit }),
    }),
  )
  api.use('/categories', categoriesRouter({ service: new CategoriesService(prisma), requireAuth: authenticated }))
  api.use('/uploads', uploadsRouter({ service: new UploadsService(prisma, images, clock), requireAuth: authenticated }))
  deps.mountApiRoutes?.(api, { requireAuth: authenticated })
  app.use('/api/v1', api)

  app.use(notFound())
  app.use(errorHandler(deps.reportError))
  return app
}
