import { DemoMercadoPagoGateway } from '../modules/payments/demo-mercadopago.js'
import { MercadoPagoSdkGateway } from '../modules/payments/mercadopago-gateway.js'
import { INTEGRATION_CREDENTIALS, TransbankGateway } from '../modules/payments/webpay-gateway.js'
import { systemClock } from '../shared/clock.js'
import { createPrisma } from '../shared/db/prisma.js'
import { createLogger } from '../shared/logger/logger.js'
import { reconcilePayments } from './reconcile-payments.job.js'

/**
 * Punto de entrada de la conciliación de pagos (specs 4B-1 y 4C-1). En desarrollo: `npm run job:payments`; en
 * producción, el cron de Railway (5B-1) corre `node dist/jobs/run-reconcile-payments.js`.
 * Necesita `DATABASE_URL`; `WEBPAY_COMMERCE_CODE` y `WEBPAY_API_KEY` son opcionales (por defecto, las
 * credenciales públicas de integración). Sin `MERCADOPAGO_ACCESS_TOKEN` usa la pasarela de demostración, que
 * vive en la memoria de la API: aquí no encuentra pagos y deja anulados los pendientes viejos de la demo.
 * Sale con código 1 si la ejecución terminó en error.
 */
async function main(): Promise<void> {
  const url = process.env.DATABASE_URL
  if (!url) {
    console.error('Falta DATABASE_URL.')
    process.exitCode = 1
    return
  }
  const commerceCode = process.env.WEBPAY_COMMERCE_CODE
  const apiKey = process.env.WEBPAY_API_KEY
  if (Boolean(commerceCode) !== Boolean(apiKey)) {
    console.error('WEBPAY_COMMERCE_CODE y WEBPAY_API_KEY van juntas (o ninguna).')
    process.exitCode = 1
    return
  }
  const logger = createLogger(process.env.LOG_LEVEL ?? 'info')
  const db = createPrisma(url)
  try {
    const gateway = new TransbankGateway(commerceCode && apiKey ? { commerceCode, apiKey } : INTEGRATION_CREDENTIALS)
    const token = process.env.MERCADOPAGO_ACCESS_TOKEN
    const mercadoPago = token ? new MercadoPagoSdkGateway(token) : new DemoMercadoPagoGateway('')
    const run = await reconcilePayments({ db, logger, clock: systemClock, gateway, mercadoPago })
    if (run.status === 'error') process.exitCode = 1
  } finally {
    await db.$disconnect()
  }
}

await main()
