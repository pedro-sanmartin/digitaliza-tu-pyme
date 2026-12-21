import transbank from 'transbank-sdk'

/**
 * Pasarela WebPay Plus (spec 4B-1, decisión 6). El servicio depende de esta interfaz: en desarrollo y
 * producción la implementa Transbank; en las pruebas, `FakeWebpayGateway` (solo `NODE_ENV=test`).
 */

export interface CreateTransactionInput {
  buyOrder: string
  sessionId: string
  amount: number
  returnUrl: string
}

export interface CreatedTransaction {
  token: string
  /** Formulario de WebPay al que el navegador envía `token_ws` por POST. */
  url: string
}

/** Lo que interesa de `commit` y `status`. Nunca incluye datos de tarjeta salvo los 4 últimos dígitos. */
export interface WebpayResult {
  status: string
  responseCode: number | null
  amount: number
  buyOrder: string
  authorizationCode: string | null
  cardLast4: string | null
}

export interface WebpayGateway {
  readonly name: 'transbank' | 'simulada'
  create(input: CreateTransactionInput): Promise<CreatedTransaction>
  commit(token: string): Promise<WebpayResult>
  status(token: string): Promise<WebpayResult>
}

export interface TransbankConfig {
  commerceCode: string
  apiKey: string
}

/** Credenciales públicas del ambiente de integración que publica Transbank. */
export const INTEGRATION_CREDENTIALS: TransbankConfig = {
  commerceCode: transbank.IntegrationCommerceCodes.WEBPAY_PLUS,
  apiKey: transbank.IntegrationApiKeys.WEBPAY,
}

interface RawResult {
  status?: unknown
  response_code?: unknown
  amount?: unknown
  buy_order?: unknown
  authorization_code?: unknown
  card_detail?: { card_number?: unknown } | null
}

/** Normaliza la respuesta de Transbank (snake_case, campos opcionales) a `WebpayResult`. */
export function toWebpayResult(raw: unknown): WebpayResult {
  const value = (raw ?? {}) as RawResult
  const last4 = typeof value.card_detail?.card_number === 'string' ? value.card_detail.card_number.slice(-4) : null
  return {
    status: typeof value.status === 'string' ? value.status : 'DESCONOCIDO',
    responseCode: typeof value.response_code === 'number' ? value.response_code : null,
    amount: typeof value.amount === 'number' ? value.amount : Number(value.amount ?? Number.NaN),
    buyOrder: typeof value.buy_order === 'string' ? value.buy_order : '',
    authorizationCode: typeof value.authorization_code === 'string' ? value.authorization_code.slice(0, 20) : null,
    cardLast4: last4 && /^\d{4}$/.test(last4) ? last4 : null,
  }
}

/** WebPay Plus del ambiente de integración de Transbank (`transbank-sdk`). */
export class TransbankGateway implements WebpayGateway {
  readonly name = 'transbank' as const
  private readonly transaction: InstanceType<typeof transbank.WebpayPlus.Transaction>

  constructor(config: TransbankConfig) {
    this.transaction = transbank.WebpayPlus.Transaction.buildForIntegration(config.commerceCode, config.apiKey)
  }

  async create(input: CreateTransactionInput): Promise<CreatedTransaction> {
    const response = (await this.transaction.create(input.buyOrder, input.sessionId, input.amount, input.returnUrl)) as {
      token?: unknown
      url?: unknown
    }
    if (typeof response.token !== 'string' || typeof response.url !== 'string') {
      throw new Error('Transbank no devolvió token ni URL')
    }
    return { token: response.token, url: response.url }
  }

  async commit(token: string): Promise<WebpayResult> {
    return toWebpayResult(await this.transaction.commit(token))
  }

  async status(token: string): Promise<WebpayResult> {
    return toWebpayResult(await this.transaction.status(token))
  }
}
