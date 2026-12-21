import { MercadoPagoConfig, Payment, Preference } from 'mercadopago'
import type { MpPayment } from './mercadopago.rules.js'

/** Pasarela de Mercado Pago Checkout Pro (spec 4C-1): el SDK real o la de demostración. */

export interface MpPreferenceInput {
  /** Orden de compra `DTP…`. */
  externalReference: string
  amount: number
  title: string
  /** Retorno a la API para éxito, fallo y pendiente. */
  returnUrl: string
  /** Webhook; `null` si la API no tiene URL pública `https`. */
  notificationUrl: string | null
}

export interface MercadoPagoGateway {
  /** `mercadopago` = SDK real (sandbox con un token `TEST-…`); `demo` = pasarela de demostración. */
  readonly name: 'mercadopago' | 'demo'
  createPreference(input: MpPreferenceInput): Promise<{ id: string; url: string }>
  getPayment(id: string): Promise<MpPayment>
  searchByReference(externalReference: string): Promise<MpPayment[]>
}

interface RawPayment {
  id?: string | number
  status?: string
  status_detail?: string
  external_reference?: string
  transaction_amount?: number
  card?: { last_four_digits?: string }
}

/** Normaliza un pago del SDK; solo guarda los 4 últimos dígitos de la tarjeta. */
export function toMpPayment(raw: RawPayment): MpPayment {
  const last4 = raw.card?.last_four_digits
  return {
    id: String(raw.id ?? ''),
    status: raw.status ?? 'unknown',
    statusDetail: raw.status_detail ?? null,
    externalReference: raw.external_reference ?? null,
    amount: typeof raw.transaction_amount === 'number' ? raw.transaction_amount : null,
    cardLast4: last4 && /^\d{4}$/.test(last4) ? last4 : null,
  }
}

const REQUEST_TIMEOUT_MS = 10_000

/** Mercado Pago con el SDK `mercadopago` 3.x. Con un token de prueba (`TEST-…`) usa el checkout de sandbox. */
export class MercadoPagoSdkGateway implements MercadoPagoGateway {
  readonly name = 'mercadopago' as const
  private readonly config: MercadoPagoConfig
  private readonly sandbox: boolean

  constructor(accessToken: string) {
    this.config = new MercadoPagoConfig({ accessToken, options: { timeout: REQUEST_TIMEOUT_MS } })
    this.sandbox = accessToken.startsWith('TEST-')
  }

  async createPreference(input: MpPreferenceInput): Promise<{ id: string; url: string }> {
    const preference = await new Preference(this.config).create({
      body: {
        items: [{ id: 'plan-emprendedor', title: input.title, quantity: 1, unit_price: input.amount, currency_id: 'CLP' }],
        external_reference: input.externalReference,
        back_urls: { success: input.returnUrl, failure: input.returnUrl, pending: input.returnUrl },
        // Mercado Pago solo vuelve solo a direcciones https; en local la persona toca "Volver al sitio".
        ...(input.returnUrl.startsWith('https://') && { auto_return: 'approved' }),
        ...(input.notificationUrl && { notification_url: input.notificationUrl }),
      },
    })
    const url = this.sandbox ? preference.sandbox_init_point : preference.init_point
    if (!preference.id || !url) throw new Error('Mercado Pago no devolvió la preferencia')
    return { id: preference.id, url }
  }

  async getPayment(id: string): Promise<MpPayment> {
    return toMpPayment((await new Payment(this.config).get({ id })) as RawPayment)
  }

  async searchByReference(externalReference: string): Promise<MpPayment[]> {
    const found = await new Payment(this.config).search({
      options: { external_reference: externalReference, sort: 'date_created', criteria: 'asc' },
    })
    return (found.results ?? []).map((raw) => toMpPayment(raw as RawPayment))
  }
}
