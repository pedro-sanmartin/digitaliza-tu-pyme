import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi'
import { z } from 'zod'
import {
  AuthResponseSchema,
  LoginBodySchema,
  MeResponseSchema,
  RegisterBodySchema,
} from '../../modules/auth/auth.schemas.js'
import { AccountExportSchema, DeleteAccountBodySchema, UpdateAccountBodySchema } from '../../modules/account/account.schemas.js'
import { DashboardSchema } from '../../modules/dashboard/dashboard.schemas.js'
import {
  CreateTicketBodySchema,
  InboxSchema,
  NpsBodySchema,
  NpsStatusSchema,
  NpsSummarySchema,
  TicketIdParamSchema,
  TicketSchema,
  TicketsSchema,
  TicketStatusFilterSchema,
  UpdateTicketBodySchema,
} from '../../modules/support/support.schemas.js'
import {
  CreateOrderBodySchema,
  ListOrdersQuerySchema,
  OrderListSchema,
  OrderResponseSchema,
  StatusBodySchema,
} from '../../modules/orders/orders.schemas.js'
import { HealthLiveSchema, HealthReadySchema } from '../../modules/health/health.schemas.js'
import {
  CategoryBodySchema,
  CategoryListSchema,
  CategoryResponseSchema,
} from '../../modules/categories/categories.schemas.js'
import {
  AdjustBodySchema,
  ExportInventoryQuerySchema,
  InventoryAlertsSchema,
  InventoryItemResponseSchema,
  InventoryListSchema,
  InventoryMovementsSchema,
  ListInventoryQuerySchema,
  MinimumBodySchema,
  RestockBodySchema,
} from '../../modules/inventory/inventory.schemas.js'
import {
  CreateProductBodySchema,
  ListProductsQuerySchema,
  ProductListSchema,
  ProductResponseSchema,
  UpdateProductBodySchema,
} from '../../modules/products/products.schemas.js'
import { MySubscriptionSchema, PlansSchema } from '../../modules/plans/plans.schemas.js'
import {
  PaymentsSchema,
  StartWebpayBodySchema,
  WebpayReturnSchema,
  WebpayStartSchema,
  MercadoPagoStartSchema,
  MercadoPagoReturnSchema,
  MercadoPagoWebhookSchema,
} from '../../modules/payments/payments.schemas.js'
import { SalesReportQuerySchema, SalesReportSchema } from '../../modules/reports/reports.schemas.js'
import {
  CreateStoreBodySchema,
  OnboardingStep1BodySchema,
  UpdateStoreBodySchema,
  OnboardingStep2BodySchema,
  OnboardingStep3BodySchema,
  OnboardingStep4BodySchema,
  SlugAvailabilitySchema,
  StoreResponseSchema,
} from '../../modules/stores/stores.schemas.js'
import {
  StorefrontOrderBodySchema,
  StorefrontOrderSchema,
  StorefrontParamSchema,
  StorefrontSchema,
} from '../../modules/storefront/storefront.schemas.js'
import { UploadSignatureSchema } from '../../modules/uploads/uploads.schemas.js'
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

  const bearer = registerAuthPaths(registry)
  registerStorePaths(registry, bearer)
  registerCatalogPaths(registry, bearer)
  registerInventoryPaths(registry, bearer)
  registerDashboardPaths(registry, bearer)
  registerOrderPaths(registry, bearer)
  registerReportPaths(registry, bearer)
  registerPlanPaths(registry, bearer)
  registerPaymentPaths(registry, bearer)
  registerAccountPaths(registry, bearer)
  registerSupportPaths(registry, bearer)
  registerStorefrontPaths(registry)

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
function registerAuthPaths(registry: OpenAPIRegistry): string {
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
  return bearer.name
}

const storeJson = (description: string) => ({
  description,
  content: { 'application/json': { schema: StoreResponseSchema } },
})

/** Endpoints de tienda y onboarding (spec 1B-1). Sesión y rol admin_tienda. */
function registerStorePaths(registry: OpenAPIRegistry, bearer: string): void {
  const security = [{ [bearer]: [] }]
  const authErrors = {
    401: problemResponse('Sin sesión o token inválido'),
    403: problemResponse('El rol no es admin_tienda'),
  }

  registry.registerPath({
    method: 'post',
    path: '/api/v1/stores',
    tags: ['stores'],
    summary: 'Paso 1 del onboarding: crea la tienda con slug único, plan gratuito y suscripción activa.',
    security,
    request: { body: { content: { 'application/json': { schema: CreateStoreBodySchema } } } },
    responses: {
      201: storeJson('Tienda creada'),
      ...authErrors,
      409: problemResponse('El usuario ya tiene una tienda'),
      422: problemResponse('Datos inválidos'),
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/api/v1/stores/me',
    tags: ['stores'],
    summary: 'La tienda del usuario, con el paso pendiente del onboarding y si está activada (D-22).',
    security,
    responses: {
      200: storeJson('Tienda'),
      ...authErrors,
      404: problemResponse('Todavía no tiene tienda: mostrar el paso 1'),
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/stores/me',
    tags: ['stores'],
    summary: 'Edita la tienda desde Mi cuenta (spec 4D-1): nombre, rubro, WhatsApp y formas de pago. El slug no cambia.',
    security,
    request: { body: { content: { 'application/json': { schema: UpdateStoreBodySchema } } } },
    responses: {
      200: storeJson('Tienda actualizada'),
      ...authErrors,
      404: problemResponse('Todavía no tiene tienda'),
      422: problemResponse('Datos inválidos'),
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/stores/me/onboarding/{step}',
    tags: ['stores'],
    summary: 'Guarda un paso del onboarding (1–4) y, con complete: true, avanza al siguiente (RB-05).',
    security,
    request: {
      params: z.object({ step: z.number().int().min(1).max(4).meta({ description: 'Paso del onboarding.' }) }),
      body: {
        content: {
          'application/json': {
            schema: z
              .union([OnboardingStep1BodySchema, OnboardingStep2BodySchema, OnboardingStep3BodySchema, OnboardingStep4BodySchema])
              .meta({ description: 'El cuerpo depende del paso: 1 datos del negocio, 2 colores, 3 sin datos, 4 métodos de pago.' }),
          },
        },
      },
    },
    responses: {
      200: storeJson('Tienda actualizada'),
      ...authErrors,
      404: problemResponse('Todavía no tiene tienda'),
      409: problemResponse('Paso posterior al pendiente, o paso 3 sin productos'),
      422: problemResponse('Datos inválidos o paso 4 sin métodos de pago'),
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/api/v1/stores/slug-availability',
    tags: ['stores'],
    summary: 'Disponibilidad de un enlace de tienda (D-06); el propio cuenta como disponible.',
    security,
    request: { query: z.object({ slug: z.string().meta({ example: 'panaderia-dona-rosa' }) }) },
    responses: {
      200: { description: 'Disponibilidad', content: { 'application/json': { schema: SlugAvailabilitySchema } } },
      ...authErrors,
      422: problemResponse('Formato inválido o palabra reservada'),
    },
  })
}

const json = (description: string, schema: z.ZodType) => ({ description, content: { 'application/json': { schema } } })

/** Catálogo: productos, categorías y firma de fotos (spec 2A-1). Sesión y rol admin_tienda, siempre en la tienda propia. */
function registerCatalogPaths(registry: OpenAPIRegistry, bearer: string): void {
  const security = [{ [bearer]: [] }]
  const common = {
    401: problemResponse('Sin sesión o token inválido'),
    403: problemResponse('El rol no es admin_tienda'),
  }
  const productId = z.object({ id: z.uuid().meta({ description: 'Id del producto.' }) })
  const categoryId = z.object({ id: z.number().int().meta({ description: 'Id de la categoría.' }) })
  const imageErrors = {
    422: problemResponse('Datos inválidos, o foto de otra carpeta o nube, de más de 5 MB o de formato no permitido'),
    503: problemResponse('Fotos sin configurar o Cloudinary sin respuesta'),
  }

  registry.registerPath({
    method: 'get',
    path: '/api/v1/products',
    tags: ['products'],
    summary: 'Lista paginada (20) con búsqueda, filtros por estado del stock (RB-03), categoría, "Más vendidos" y uso del plan.',
    security,
    request: { query: ListProductsQuerySchema },
    responses: {
      200: json('Productos', ProductListSchema),
      ...common,
      409: problemResponse('Todavía no tiene tienda'),
      422: problemResponse('Parámetros inválidos'),
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/api/v1/products',
    tags: ['products'],
    summary: 'Crea un producto con su inventario, respetando el límite del plan (RB-01).',
    security,
    request: { body: { content: { 'application/json': { schema: CreateProductBodySchema } } } },
    responses: {
      201: json('Producto creado', ProductResponseSchema),
      ...common,
      404: problemResponse('La categoría no existe en la tienda'),
      409: problemResponse('Sin tienda, límite del plan alcanzado o SKU repetido'),
      ...imageErrors,
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/api/v1/products/{id}',
    tags: ['products'],
    summary: 'Detalle del producto, con descripción, fechas y si tiene ventas.',
    security,
    request: { params: productId },
    responses: {
      200: json('Producto', ProductResponseSchema),
      ...common,
      404: problemResponse('No existe en la tienda'),
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/products/{id}',
    tags: ['products'],
    summary: 'Edición parcial; audita los valores anteriores y nuevos. Al cambiar la foto se borra la anterior.',
    security,
    request: { params: productId, body: { content: { 'application/json': { schema: UpdateProductBodySchema } } } },
    responses: {
      200: json('Producto actualizado', ProductResponseSchema),
      ...common,
      404: problemResponse('El producto o la categoría no existen en la tienda'),
      409: problemResponse('SKU repetido en la tienda'),
      ...imageErrors,
    },
  })

  registry.registerPath({
    method: 'delete',
    path: '/api/v1/products/{id}',
    tags: ['products'],
    summary: 'Elimina un producto sin ventas, con su inventario, movimientos y foto.',
    security,
    request: { params: productId },
    responses: {
      204: { description: 'Producto eliminado' },
      ...common,
      404: problemResponse('No existe en la tienda'),
      409: problemResponse('Tiene ventas: ocultarlo en vez de eliminarlo'),
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/api/v1/categories',
    tags: ['categories'],
    summary: 'Categorías de la tienda por nombre, con la cantidad de productos.',
    security,
    responses: { 200: json('Categorías', CategoryListSchema), ...common, 409: problemResponse('Todavía no tiene tienda') },
  })

  registry.registerPath({
    method: 'post',
    path: '/api/v1/categories',
    tags: ['categories'],
    summary: 'Crea una categoría (nombre único en la tienda, sin distinguir mayúsculas).',
    security,
    request: { body: { content: { 'application/json': { schema: CategoryBodySchema } } } },
    responses: {
      201: json('Categoría creada', CategoryResponseSchema),
      ...common,
      409: problemResponse('Sin tienda o nombre repetido'),
      422: problemResponse('Datos inválidos'),
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/categories/{id}',
    tags: ['categories'],
    summary: 'Renombra una categoría.',
    security,
    request: { params: categoryId, body: { content: { 'application/json': { schema: CategoryBodySchema } } } },
    responses: {
      200: json('Categoría renombrada', CategoryResponseSchema),
      ...common,
      404: problemResponse('No existe en la tienda'),
      409: problemResponse('Nombre repetido'),
      422: problemResponse('Datos inválidos'),
    },
  })

  registry.registerPath({
    method: 'delete',
    path: '/api/v1/categories/{id}',
    tags: ['categories'],
    summary: 'Borra una categoría; sus productos quedan sin categoría.',
    security,
    request: { params: categoryId },
    responses: { 204: { description: 'Categoría borrada' }, ...common, 404: problemResponse('No existe en la tienda') },
  })

  registry.registerPath({
    method: 'post',
    path: '/api/v1/uploads/signature',
    tags: ['uploads'],
    summary: 'Firma de corta vida para subir una foto directo a Cloudinary, en la carpeta de la tienda (D-05).',
    security,
    responses: {
      200: json('Firma de subida', UploadSignatureSchema),
      ...common,
      409: problemResponse('Todavía no tiene tienda'),
      503: problemResponse('Fotos sin configurar'),
    },
  })
}

/** Inventario (spec 2B-1). Sesión y rol admin_tienda, siempre en la tienda propia. */
function registerInventoryPaths(registry: OpenAPIRegistry, bearer: string): void {
  const security = [{ [bearer]: [] }]
  const common = {
    401: problemResponse('Sin sesión o token inválido'),
    403: problemResponse('El rol no es admin_tienda'),
    409: problemResponse('Todavía no tiene tienda'),
  }
  const productId = z.object({ productId: z.uuid().meta({ description: 'Id del producto.' }) })
  const body = (schema: z.ZodType) => ({ body: { content: { 'application/json': { schema } } } })

  registry.registerPath({
    method: 'get',
    path: '/api/v1/inventory',
    tags: ['inventory'],
    summary: 'Stock por producto (20 por página), primero lo urgente, con filtro por estado (RB-03), búsqueda y contadores de la tienda.',
    security,
    request: { query: ListInventoryQuerySchema },
    responses: { 200: json('Inventario', InventoryListSchema), ...common, 422: problemResponse('Parámetros inválidos') },
  })

  registry.registerPath({
    method: 'get',
    path: '/api/v1/inventory/alerts',
    tags: ['inventory'],
    summary: 'Productos con stock bajo y agotados, para la campana del encabezado (D-17).',
    security,
    responses: { 200: json('Alertas', InventoryAlertsSchema), ...common },
  })

  registry.registerPath({
    method: 'get',
    path: '/api/v1/inventory/export',
    tags: ['inventory'],
    summary: 'CSV del filtro actual, sin paginar: separado por punto y coma, UTF-8 con BOM, con fórmulas neutralizadas.',
    security,
    request: { query: ExportInventoryQuerySchema },
    responses: {
      200: {
        description: 'Archivo `inventario-AAAA-MM-DD.csv` (fecha de Chile)',
        content: { 'text/csv': { schema: z.string().meta({ example: 'Producto;SKU;Stock actual;Stock mínimo;Estado;Visible en la vitrina' }) } },
      },
      ...common,
      422: problemResponse('Parámetros inválidos'),
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/api/v1/inventory/{productId}/restock',
    tags: ['inventory'],
    summary: 'Reponer: suma unidades y registra un movimiento de entrada (auditado).',
    security,
    request: { params: productId, ...body(RestockBodySchema) },
    responses: {
      200: json('Ítem actualizado', InventoryItemResponseSchema),
      ...common,
      404: problemResponse('No existe en la tienda'),
      422: problemResponse('Datos inválidos o el stock pasaría de 1.000.000'),
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/api/v1/inventory/{productId}/adjust',
    tags: ['inventory'],
    summary: 'Corregir stock: fija el valor real y registra un ajuste con la diferencia y el motivo (auditado).',
    security,
    request: { params: productId, ...body(AdjustBodySchema) },
    responses: {
      200: json('Ítem actualizado', InventoryItemResponseSchema),
      ...common,
      404: problemResponse('No existe en la tienda'),
      422: problemResponse('Datos inválidos, sin motivo o el stock ya tiene ese valor'),
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/inventory/{productId}',
    tags: ['inventory'],
    summary: 'Cambia el stock mínimo que dispara la alerta (auditado, sin movimiento).',
    security,
    request: { params: productId, ...body(MinimumBodySchema) },
    responses: {
      200: json('Ítem actualizado', InventoryItemResponseSchema),
      ...common,
      404: problemResponse('No existe en la tienda'),
      422: problemResponse('Datos inválidos'),
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/api/v1/inventory/{productId}/movements',
    tags: ['inventory'],
    summary: 'Los últimos 20 movimientos del producto, del más nuevo al más antiguo.',
    security,
    request: { params: productId },
    responses: {
      200: json('Movimientos', InventoryMovementsSchema),
      ...common,
      404: problemResponse('No existe en la tienda'),
    },
  })
}

/** Dashboard (spec 2C-1). Sesión y rol admin_tienda, siempre en la tienda propia. */
function registerDashboardPaths(registry: OpenAPIRegistry, bearer: string): void {
  registry.registerPath({
    method: 'get',
    path: '/api/v1/dashboard',
    tags: ['dashboard'],
    summary:
      'Resumen del negocio: ventas de hoy contra ayer a la misma hora, pedidos pendientes, uso del plan, alertas de stock, ventas de los últimos 7 días y los 5 pedidos más nuevos (hora de Chile).',
    security: [{ [bearer]: [] }],
    responses: {
      200: json('Resumen', DashboardSchema),
      401: problemResponse('Sin sesión o token inválido'),
      403: problemResponse('El rol no es admin_tienda'),
      409: problemResponse('Todavía no tiene tienda'),
    },
  })
}

/** Reportes de ventas (spec 3C-1). Sesión y rol admin_tienda, siempre en la tienda propia; lo avanzado según el plan (D-08). */
function registerReportPaths(registry: OpenAPIRegistry, bearer: string): void {
  const security = [{ [bearer]: [] }]
  const common = {
    401: problemResponse('Sin sesión o token inválido'),
    409: problemResponse('Todavía no tiene tienda'),
    422: problemResponse('Período inválido: fechas inexistentes, desordenadas, en el futuro, de más de 366 días o parámetros de más'),
  }

  registry.registerPath({
    method: 'get',
    path: '/api/v1/reports/sales',
    tags: ['reports'],
    summary:
      'Ventas del período (pedidos no cancelados, hora de Chile): total, pedidos, ticket promedio, serie, más vendidos y, con el Plan Emprendedor, comparación con el período anterior y canales.',
    security,
    request: { query: SalesReportQuerySchema },
    responses: {
      200: json('Reporte', SalesReportSchema),
      ...common,
      403: problemResponse('El rol no es admin_tienda, o un período distinto de 7d sin el Plan Emprendedor'),
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/api/v1/reports/sales.csv',
    tags: ['reports'],
    summary:
      'Exporta las ventas del período a CSV para Excel (separador ; y UTF-8 con BOM, D-14). Solo con el Plan Emprendedor; queda en la auditoría.',
    security,
    request: { query: SalesReportQuerySchema },
    responses: {
      200: {
        description: 'Archivo CSV (una fila por venta)',
        headers: {
          'Content-Disposition': {
            description: 'attachment; filename="ventas-<slug>-<desde>-al-<hasta>.csv"',
            schema: { type: 'string' as const },
          },
        },
        content: { 'text/csv': { schema: z.string() } },
      },
      ...common,
      403: problemResponse('El rol no es admin_tienda, o la tienda no tiene el Plan Emprendedor'),
    },
  })
}

/** Pedidos (spec 3A-1). Sesión y rol admin_tienda, siempre en la tienda propia. */
function registerOrderPaths(registry: OpenAPIRegistry, bearer: string): void {
  const security = [{ [bearer]: [] }]
  const common = {
    401: problemResponse('Sin sesión o token inválido'),
    403: problemResponse('El rol no es admin_tienda'),
  }
  const id = z.object({ id: z.uuid().meta({ description: 'Id del pedido.' }) })
  const body = (schema: z.ZodType) => ({ body: { content: { 'application/json': { schema } } } })

  registry.registerPath({
    method: 'get',
    path: '/api/v1/orders',
    tags: ['orders'],
    summary: 'Pedidos (20 por página), del más nuevo al más antiguo, con filtro por estado, búsqueda e indicadores de la tienda.',
    security,
    request: { query: ListOrdersQuerySchema },
    responses: {
      200: json('Pedidos', OrderListSchema),
      ...common,
      409: problemResponse('Todavía no tiene tienda'),
      422: problemResponse('Parámetros inválidos'),
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/api/v1/orders',
    tags: ['orders'],
    summary: 'Pedido manual (WhatsApp o tienda física): parte como Nuevo, con los precios del catálogo y el código correlativo siguiente (auditado).',
    security,
    request: body(CreateOrderBodySchema),
    responses: {
      201: json('Pedido creado', OrderResponseSchema),
      ...common,
      409: problemResponse('Sin tienda, o un producto sin stock suficiente (control blando, D-21)'),
      422: problemResponse('Datos inválidos o un producto que no es de la tienda'),
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/api/v1/orders/{id}',
    tags: ['orders'],
    summary: 'Detalle del pedido con sus líneas, los datos del cliente y las transiciones posibles (RB-04).',
    security,
    request: { params: id },
    responses: {
      200: json('Pedido', OrderResponseSchema),
      ...common,
      404: problemResponse('No existe en la tienda'),
      409: problemResponse('Todavía no tiene tienda'),
      422: problemResponse('Id inválido'),
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/api/v1/orders/{id}/status',
    tags: ['orders'],
    summary:
      'Aceptar, despachar (descuenta el stock con una salida por línea, D-21), entregar o cancelar con motivo opcional (RB-04, auditado).',
    security,
    request: { params: id, ...body(StatusBodySchema) },
    responses: {
      200: json('Pedido actualizado', OrderResponseSchema),
      ...common,
      404: problemResponse('No existe en la tienda'),
      409: problemResponse('Transición no permitida, stock insuficiente al despachar o sin tienda'),
      422: problemResponse('Datos inválidos'),
    },
  })
}

/** Endpoints públicos de la vitrina `/api/v1/storefront` (spec 3B-1, D-09): sin `bearerAuth`. */
function registerPlanPaths(registry: OpenAPIRegistry, bearer: string): void {
  registry.registerPath({
    method: 'get',
    path: '/api/v1/plans',
    tags: ['plans'],
    summary: 'Planes activos ordenados por precio, con su límite de productos y si incluyen reportes avanzados (RB-01, RB-02, D-08). Pública.',
    security: [],
    responses: { 200: json('Planes', PlansSchema) },
  })

  registry.registerPath({
    method: 'get',
    path: '/api/v1/subscriptions/me',
    tags: ['plans'],
    summary:
      'Plan y vigencia de la tienda de la sesión: un mes calendario que vence a medianoche de Chile, días que quedan y el aviso de por vencer o vencido.',
    security: [{ [bearer]: [] }],
    responses: {
      200: json('Suscripción', MySubscriptionSchema),
      401: problemResponse('Sin sesión o token inválido'),
      403: problemResponse('El rol no es admin_tienda'),
      409: problemResponse('Todavía no tiene tienda'),
    },
  })
}

/** Endpoints de `/api/v1/payments` (spec 4B-1): pago del Plan Emprendedor con WebPay Plus. */
function registerPaymentPaths(registry: OpenAPIRegistry, bearer: string): void {
  registry.registerPath({
    method: 'post',
    path: '/api/v1/payments/webpay',
    tags: ['payments'],
    summary:
      'Crea la transacción de WebPay Plus (integración) para pagar el Plan Emprendedor por 1, 3, 6 o 12 meses. El monto se calcula en el servidor; el navegador envía `token_ws` por POST a `url`.',
    security: [{ [bearer]: [] }],
    request: { body: { content: { 'application/json': { schema: StartWebpayBodySchema } } } },
    responses: {
      201: json('Transacción creada; el pago queda pendiente', WebpayStartSchema),
      401: problemResponse('Sin sesión o token inválido'),
      403: problemResponse('El rol no es admin_tienda'),
      409: problemResponse('Todavía no tiene tienda'),
      422: problemResponse('Meses distintos de 1, 3, 6 o 12'),
      502: problemResponse('WebPay no respondió'),
    },
  })

  const returnDoc = {
    path: '/api/v1/payments/webpay/return',
    tags: ['payments'],
    summary:
      'Retorno de WebPay (público): confirma el pago con Transbank, activa o extiende el plan si se aprobó (idempotente) y redirige a `/cuenta?pago=aprobado|rechazado|anulado|pendiente|error#mi-plan`.',
    security: [],
    responses: { 303: { description: 'Redirección a "Mi plan" con el resultado' } },
  }
  registry.registerPath({ ...returnDoc, method: 'get', request: { query: WebpayReturnSchema } })
  registry.registerPath({
    ...returnDoc,
    method: 'post',
    request: { body: { content: { 'application/x-www-form-urlencoded': { schema: WebpayReturnSchema } } } },
  })

  registry.registerPath({
    method: 'post',
    path: '/api/v1/payments/mercadopago',
    tags: ['payments'],
    summary:
      'Crea la preferencia de Mercado Pago Checkout Pro (sandbox, o la pasarela de demostración sin `MERCADOPAGO_ACCESS_TOKEN`) para pagar el Plan Emprendedor por 1, 3, 6 o 12 meses. El monto se calcula en el servidor; el navegador va a `url`.',
    security: [{ [bearer]: [] }],
    request: { body: { content: { 'application/json': { schema: StartWebpayBodySchema } } } },
    responses: {
      201: json('Preferencia creada; el pago queda pendiente', MercadoPagoStartSchema),
      401: problemResponse('Sin sesión o token inválido'),
      403: problemResponse('El rol no es admin_tienda'),
      409: problemResponse('Todavía no tiene tienda'),
      422: problemResponse('Meses distintos de 1, 3, 6 o 12'),
      502: problemResponse('Mercado Pago no respondió'),
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/api/v1/payments/mercadopago/return',
    tags: ['payments'],
    summary:
      'Retorno de Checkout Pro (público): consulta el pago en Mercado Pago, activa o extiende el plan si se aprobó (idempotente) y redirige a `/cuenta?pago=aprobado|rechazado|anulado|pendiente|error#mi-plan`. Sin `payment_id`, el pago queda anulado.',
    security: [],
    request: { query: MercadoPagoReturnSchema },
    responses: { 303: { description: 'Redirección a "Mi plan" con el resultado' } },
  })

  registry.registerPath({
    method: 'post',
    path: '/api/v1/payments/mercadopago/webhook',
    tags: ['payments'],
    summary:
      'Webhook de Mercado Pago (público): verifica `x-signature` (HMAC-SHA256 con `MERCADOPAGO_WEBHOOK_SECRET`), consulta el pago y lo aplica de forma idempotente.',
    security: [],
    request: {
      headers: z.object({ 'x-signature': z.string(), 'x-request-id': z.string() }),
      body: { content: { 'application/json': { schema: MercadoPagoWebhookSchema } } },
    },
    responses: {
      200: { description: 'Aviso procesado o ignorado' },
      401: problemResponse('Firma ausente o inválida'),
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/api/v1/payments',
    tags: ['payments'],
    summary: 'Los 20 pagos más recientes de la tienda de la sesión.',
    security: [{ [bearer]: [] }],
    responses: {
      200: json('Pagos', PaymentsSchema),
      401: problemResponse('Sin sesión o token inválido'),
      403: problemResponse('El rol no es admin_tienda'),
      409: problemResponse('Todavía no tiene tienda'),
    },
  })
}

function registerStorefrontPaths(registry: OpenAPIRegistry): void {
  const params = { params: StorefrontParamSchema }
  const notFound = problemResponse('Tienda no encontrada: no existe, está inactiva o no terminó el onboarding')

  registry.registerPath({
    method: 'get',
    path: '/api/v1/storefront/{slug}',
    tags: ['storefront'],
    summary: 'Vitrina pública: datos de la tienda, categorías y productos publicados con su disponibilidad (sin stock exacto).',
    security: [],
    request: params,
    responses: {
      200: json('Vitrina', StorefrontSchema),
      404: notFound,
      429: problemResponse('Límite de solicitudes superado'),
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/api/v1/storefront/{slug}/orders',
    tags: ['storefront'],
    summary:
      'Pedido web sin cuenta: parte como Nuevo con canal `web`, los precios del catálogo y el código correlativo siguiente (10 por hora por IP).',
    security: [],
    request: { ...params, body: { content: { 'application/json': { schema: StorefrontOrderBodySchema } } } },
    responses: {
      201: json('Pedido recibido', StorefrontOrderSchema),
      400: problemResponse('Campo trampa con texto (bot)'),
      404: notFound,
      409: problemResponse('Un producto sin stock suficiente (control blando, D-21)'),
      422: problemResponse('Datos inválidos o un producto que ya no está disponible'),
      429: problemResponse('Demasiados pedidos desde la misma IP'),
    },
  })
}

/** Mi cuenta (spec 4D-1): editar el nombre, descargar los datos y eliminar la cuenta (Ley 19.628). */
function registerAccountPaths(registry: OpenAPIRegistry, bearer: string): void {
  const security = [{ [bearer]: [] }]
  const authErrors = {
    401: problemResponse('Sin sesión o token inválido'),
    403: problemResponse('El rol no es admin_tienda'),
  }
  registry.registerPath({
    method: 'patch',
    path: '/api/v1/account/me',
    tags: ['account'],
    summary: 'Cambia el nombre de la persona (auditado).',
    security,
    request: { body: { content: { 'application/json': { schema: UpdateAccountBodySchema } } } },
    responses: { 200: json('Usuario actualizado', MeResponseSchema), ...authErrors, 422: problemResponse('Datos inválidos') },
  })
  registry.registerPath({
    method: 'get',
    path: '/api/v1/account/export',
    tags: ['account'],
    summary: 'Descarga todos los datos de la cuenta y su tienda en JSON (sin la contraseña; auditado, `no-store`).',
    security,
    responses: { 200: json('Datos de la cuenta (adjunto)', AccountExportSchema), ...authErrors },
  })
  registry.registerPath({
    method: 'delete',
    path: '/api/v1/account/me',
    tags: ['account'],
    summary:
      'Elimina la cuenta: anonimiza la persona, la tienda y los clientes de sus pedidos, borra sesiones, tickets y encuestas, y despublica los productos. Conserva ventas, pagos y suscripciones sin datos personales.',
    security,
    request: { body: { content: { 'application/json': { schema: DeleteAccountBodySchema } } } },
    responses: {
      204: { description: 'Cuenta eliminada; borra la cookie de sesión' },
      ...authErrors,
      401: problemResponse('Sin sesión, o la contraseña no es correcta'),
      409: problemResponse('La cuenta de demostración no se puede eliminar'),
      422: problemResponse('Falta la contraseña o la palabra ELIMINAR'),
    },
  })
}

/** Soporte, encuesta NPS y bandeja de admin_plataforma (spec 4D-1, D-10). */
function registerSupportPaths(registry: OpenAPIRegistry, bearer: string): void {
  const security = [{ [bearer]: [] }]
  const owner = {
    401: problemResponse('Sin sesión o token inválido'),
    403: problemResponse('El rol no es admin_tienda'),
    409: problemResponse('Todavía no tiene tienda'),
  }
  const admin = {
    401: problemResponse('Sin sesión o token inválido'),
    403: problemResponse('El rol no es admin_plataforma'),
  }
  registry.registerPath({
    method: 'post',
    path: '/api/v1/support/tickets',
    tags: ['support'],
    summary: 'Crea un ticket de soporte (hasta 5 sin resolver por tienda).',
    security,
    request: { body: { content: { 'application/json': { schema: CreateTicketBodySchema } } } },
    responses: {
      201: json('Ticket creado', z.object({ ticket: TicketSchema })),
      ...owner,
      409: problemResponse('Sin tienda, o ya tiene 5 tickets sin resolver'),
      422: problemResponse('Datos inválidos'),
    },
  })
  registry.registerPath({
    method: 'get',
    path: '/api/v1/support/tickets',
    tags: ['support'],
    summary: 'Los tickets de la tienda de la sesión, con su estado y respuesta.',
    security,
    responses: { 200: json('Tickets', TicketsSchema), ...owner },
  })
  registry.registerPath({
    method: 'get',
    path: '/api/v1/nps/me',
    tags: ['support'],
    summary: 'Si corresponde mostrar la encuesta NPS (7 días de uso; una vez cada 90 días).',
    security,
    responses: { 200: json('Estado de la encuesta', NpsStatusSchema), ...owner },
  })
  registry.registerPath({
    method: 'post',
    path: '/api/v1/nps',
    tags: ['support'],
    summary: 'Guarda la respuesta de la encuesta NPS (0 a 10 y comentario opcional).',
    security,
    request: { body: { content: { 'application/json': { schema: NpsBodySchema } } } },
    responses: {
      201: { description: 'Respuesta guardada' },
      ...owner,
      409: problemResponse('Sin tienda, o la encuesta no corresponde todavía'),
      422: problemResponse('Puntaje fuera de 0 a 10 o comentario muy largo'),
    },
  })
  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/support/tickets',
    tags: ['admin'],
    summary: 'Bandeja de soporte: tickets por estado (por defecto abiertos, del más antiguo al más nuevo) y contadores.',
    security,
    request: { query: TicketStatusFilterSchema },
    responses: { 200: json('Bandeja', InboxSchema), ...admin },
  })
  registry.registerPath({
    method: 'patch',
    path: '/api/v1/admin/support/tickets/{id}',
    tags: ['admin'],
    summary: 'Cambia el estado de un ticket y, opcionalmente, guarda la respuesta visible para el emprendedor.',
    security,
    request: { params: TicketIdParamSchema, body: { content: { 'application/json': { schema: UpdateTicketBodySchema } } } },
    responses: {
      200: json('Ticket actualizado', z.object({ ticket: TicketSchema })),
      ...admin,
      404: problemResponse('Ticket no encontrado'),
      422: problemResponse('Resolver sin respuesta, o datos inválidos'),
    },
  })
  registry.registerPath({
    method: 'get',
    path: '/api/v1/admin/nps',
    tags: ['admin'],
    summary: 'Resumen del NPS de los últimos 90 días: promotores, pasivos, detractores, puntaje y últimos comentarios.',
    security,
    responses: { 200: json('Resumen del NPS', NpsSummarySchema), ...admin },
  })
}
