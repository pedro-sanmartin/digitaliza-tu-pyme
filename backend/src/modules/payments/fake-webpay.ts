import { randomUUID } from 'node:crypto'
import express, { Router } from 'express'
import type { CreatedTransaction, CreateTransactionInput, WebpayGateway, WebpayResult } from './webpay-gateway.js'

/**
 * Pasarela WebPay simulada (spec 4B-1, decisión 6): solo existe con `NODE_ENV=test`, para la integración y
 * las E2E, que así no dependen de la red ni de Transbank. Imita lo que importa de WebPay Plus: un
 * formulario que vuelve al retorno con `token_ws` (pagar o rechazar) o con `TBK_TOKEN` (anular), y
 * `commit` y `status` con los estados de Transbank. El ambiente real se verifica en vivo.
 */

type FakeState = 'INITIALIZED' | 'PAID' | 'FAILED' | 'AUTHORIZED' | 'ABORTED'

interface FakeTransaction extends CreateTransactionInput {
  token: string
  state: FakeState
}

type FailurePoint = 'create' | 'commit' | 'status'

export const FAKE_CARD_LAST4 = '6623'
const FORM_PATH = '/api/v1/payments/webpay/simulada'

export class FakeWebpayGateway implements WebpayGateway {
  readonly name = 'simulada' as const
  private readonly transactions = new Map<string, FakeTransaction>()
  private readonly failures = new Set<FailurePoint>()

  /** @param publicUrl URL pública del backend (`API_PUBLIC_URL`), para la URL del formulario simulado. */
  constructor(
    private readonly publicUrl: string,
    nodeEnv: string | undefined = process.env.NODE_ENV,
  ) {
    if (nodeEnv !== 'test') throw new Error('La pasarela WebPay simulada solo se permite con NODE_ENV=test')
  }

  // --- Ayudas para las pruebas -------------------------------------------------------------------

  /** La próxima llamada a `point` falla como si Transbank no respondiera. */
  failNext(point: FailurePoint): void {
    this.failures.add(point)
  }

  /** Simula lo que hace la persona en el formulario de WebPay. */
  pay(token: string, outcome: 'aprobar' | 'rechazar' = 'aprobar'): void {
    this.find(token).state = outcome === 'aprobar' ? 'PAID' : 'FAILED'
  }

  abort(token: string): void {
    this.find(token).state = 'ABORTED'
  }

  /** Cambia el monto informado, para probar que un monto distinto no se aprueba. */
  tamperAmount(token: string, amount: number): void {
    this.find(token).amount = amount
  }

  transaction(token: string): FakeTransaction | undefined {
    return this.transactions.get(token)
  }

  // --- WebpayGateway -----------------------------------------------------------------------------

  async create(input: CreateTransactionInput): Promise<CreatedTransaction> {
    this.maybeFail('create')
    const token = `sim_${randomUUID().replaceAll('-', '')}`
    this.transactions.set(token, { ...input, token, state: 'INITIALIZED' })
    return { token, url: `${this.publicUrl}${FORM_PATH}` }
  }

  async commit(token: string): Promise<WebpayResult> {
    this.maybeFail('commit')
    const transaction = this.find(token)
    // Como Transbank: solo se confirma una vez, y no se confirma lo que no se pagó.
    if (transaction.state === 'PAID') {
      transaction.state = 'AUTHORIZED'
      return this.result(transaction, 'AUTHORIZED', 0)
    }
    if (transaction.state === 'FAILED') return this.result(transaction, 'FAILED', -1)
    throw new Error(`Transacción simulada en estado ${transaction.state}: no se puede confirmar`)
  }

  async status(token: string): Promise<WebpayResult> {
    this.maybeFail('status')
    const transaction = this.find(token)
    switch (transaction.state) {
      case 'PAID':
      case 'AUTHORIZED':
        return this.result(transaction, 'AUTHORIZED', 0)
      case 'FAILED':
        return this.result(transaction, 'FAILED', -1)
      case 'ABORTED':
        return this.result(transaction, 'ABORTED', null)
      default:
        return this.result(transaction, 'INITIALIZED', null)
    }
  }

  private result(transaction: FakeTransaction, status: string, responseCode: number | null): WebpayResult {
    const paid = responseCode === 0
    return {
      status,
      responseCode,
      amount: transaction.amount,
      buyOrder: transaction.buyOrder,
      authorizationCode: paid ? '1213' : null,
      cardLast4: status === 'INITIALIZED' || status === 'ABORTED' ? null : FAKE_CARD_LAST4,
    }
  }

  private find(token: string): FakeTransaction {
    const transaction = this.transactions.get(token)
    if (!transaction) throw new Error('Token de transacción simulada desconocido')
    return transaction
  }

  private maybeFail(point: FailurePoint): void {
    if (this.failures.delete(point)) throw new Error(`Falla simulada de WebPay en ${point}`)
  }
}

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)

const clp = (amount: number): string => `$${amount.toLocaleString('es-CL')}`

/** Página del formulario simulado: sin estilos en línea, para respetar la CSP de la API. */
function formPage(transaction: FakeTransaction): string {
  const token = escapeHtml(transaction.token)
  const action = (value: string, label: string) => `
    <form method="post" action="${FORM_PATH}/resultado">
      <input type="hidden" name="token_ws" value="${token}">
      <input type="hidden" name="accion" value="${value}">
      <button type="submit">${label}</button>
    </form>`
  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><title>WebPay simulado · DigitalizaTuPyme</title></head>
<body>
  <main>
    <h1>WebPay simulado</h1>
    <p>Pasarela de prueba (solo NODE_ENV=test). Orden ${escapeHtml(transaction.buyOrder)} por ${clp(transaction.amount)}.</p>
    ${action('aprobar', 'Pagar')}
    ${action('rechazar', 'Rechazar el pago')}
    ${action('anular', 'Anular')}
  </main>
</body>
</html>`
}

/** Rutas del formulario simulado. Se montan solo si la pasarela es la simulada (`NODE_ENV=test`). */
export function fakeWebpayRouter(gateway: FakeWebpayGateway): Router {
  const router = Router()
  router.use(express.urlencoded({ extended: false, limit: '10kb' }))

  const showForm: express.RequestHandler = (req, res) => {
    const token = (req.body as Record<string, unknown> | undefined)?.token_ws ?? req.query.token_ws
    const transaction = typeof token === 'string' ? gateway.transaction(token) : undefined
    if (!transaction) {
      res.status(404).type('text/plain').send('Transacción simulada desconocida')
      return
    }
    res.type('html').send(formPage(transaction))
  }
  router.get('/', showForm)
  router.post('/', showForm)

  router.post('/resultado', (req, res) => {
    const body = req.body as Record<string, unknown>
    const token = typeof body.token_ws === 'string' ? body.token_ws : ''
    const transaction = gateway.transaction(token)
    if (!transaction) {
      res.status(404).type('text/plain').send('Transacción simulada desconocida')
      return
    }
    const target = new URL(transaction.returnUrl)
    if (body.accion === 'anular') {
      gateway.abort(token)
      target.searchParams.set('TBK_TOKEN', token)
      target.searchParams.set('TBK_ORDEN_COMPRA', transaction.buyOrder)
      target.searchParams.set('TBK_ID_SESION', transaction.sessionId)
    } else {
      gateway.pay(token, body.accion === 'rechazar' ? 'rechazar' : 'aprobar')
      target.searchParams.set('token_ws', token)
    }
    res.redirect(303, target.toString())
  })
  return router
}
