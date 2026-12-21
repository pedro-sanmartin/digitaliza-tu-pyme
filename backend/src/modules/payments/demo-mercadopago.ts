import { randomUUID } from 'node:crypto'
import express, { Router } from 'express'
import type { MercadoPagoGateway, MpPreferenceInput } from './mercadopago-gateway.js'
import type { MpPayment } from './mercadopago.rules.js'

/**
 * Mercado Pago de demostración (spec 4C-1, decisión 1): sin `MERCADOPAGO_ACCESS_TOKEN` la app usa esta
 * pasarela, que guarda las preferencias en memoria y sirve una página de pago propia. Vuelve al retorno con
 * los mismos parámetros que Checkout Pro, y `getPayment` / `searchByReference` responden como la API, así
 * que el retorno, el webhook y la conciliación recorren el mismo código que con el sandbox real.
 * No mueve dinero y lo dice en su página.
 */

interface DemoPreference extends MpPreferenceInput {
  id: string
}

type FailurePoint = 'create' | 'get' | 'search'
export type DemoAction = 'pagar' | 'rechazar'

export const DEMO_CARD_LAST4 = '4242'
const PAGE_PATH = '/api/v1/payments/mercadopago/demo'

export class DemoMercadoPagoGateway implements MercadoPagoGateway {
  readonly name = 'demo' as const
  private readonly preferences = new Map<string, DemoPreference>()
  private readonly payments = new Map<string, MpPayment>()
  private readonly failures = new Set<FailurePoint>()
  private sequence = 0

  /** @param publicUrl URL pública del backend (`API_PUBLIC_URL`), para la URL de la página de pago. */
  constructor(private readonly publicUrl: string) {}

  async createPreference(input: MpPreferenceInput): Promise<{ id: string; url: string }> {
    this.failIfAsked('create')
    const id = `demo-${randomUUID()}`
    this.preferences.set(id, { ...input, id })
    return { id, url: `${this.publicUrl}${PAGE_PATH}?preferencia=${encodeURIComponent(id)}` }
  }

  async getPayment(id: string): Promise<MpPayment> {
    this.failIfAsked('get')
    const payment = this.payments.get(id)
    if (!payment) throw new Error(`Pago de demostración desconocido: ${id}`)
    return { ...payment }
  }

  async searchByReference(externalReference: string): Promise<MpPayment[]> {
    this.failIfAsked('search')
    return [...this.payments.values()].filter((payment) => payment.externalReference === externalReference).map((p) => ({ ...p }))
  }

  preference(id: string): DemoPreference | undefined {
    return this.preferences.get(id)
  }

  /** Lo que hace la persona en la página de pago: un pago aprobado o rechazado, con su id numérico. */
  pay(preferenceId: string, action: DemoAction): MpPayment {
    const preference = this.preferences.get(preferenceId)
    if (!preference) throw new Error(`Preferencia de demostración desconocida: ${preferenceId}`)
    this.sequence += 1
    const payment: MpPayment = {
      id: `${Date.now()}${String(this.sequence).padStart(3, '0')}`,
      status: action === 'pagar' ? 'approved' : 'rejected',
      statusDetail: action === 'pagar' ? 'accredited' : 'cc_rejected_other_reason',
      externalReference: preference.externalReference,
      amount: preference.amount,
      cardLast4: DEMO_CARD_LAST4,
    }
    this.payments.set(payment.id, payment)
    return { ...payment }
  }

  // --- Ayudas para las pruebas -------------------------------------------------------------------

  /** La próxima llamada a `point` falla como si Mercado Pago no respondiera. */
  failNext(point: FailurePoint): void {
    this.failures.add(point)
  }

  /** Cambia un pago ya hecho (p. ej. otro monto o estado), como si Mercado Pago lo informara distinto. */
  setPayment(id: string, change: Partial<MpPayment>): void {
    const payment = this.payments.get(id)
    if (!payment) throw new Error(`Pago de demostración desconocido: ${id}`)
    this.payments.set(id, { ...payment, ...change })
  }

  private failIfAsked(point: FailurePoint): void {
    if (this.failures.delete(point)) throw new Error(`Mercado Pago de demostración no respondió (${point})`)
  }
}

const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)

const clp = (amount: number): string => `$${amount.toLocaleString('es-CL')}`

function page(preference: DemoPreference): string {
  const id = escapeHtml(preference.id)
  const action = (value: string, label: string, kind: string) => `
      <form method="post" action="${PAGE_PATH}/resultado">
        <input type="hidden" name="preferencia" value="${id}">
        <input type="hidden" name="accion" value="${value}">
        <button type="submit" class="${kind}">${label}</button>
      </form>`
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Mercado Pago (demostración) · DigitalizaTuPyme</title>
  <link rel="stylesheet" href="${PAGE_PATH}/estilos.css">
</head>
<body>
  <main>
    <p class="etiqueta">Demostración</p>
    <h1>Pagar con Mercado Pago</h1>
    <p class="aviso">Esta es una pasarela de demostración de DigitalizaTuPyme: no se cobra dinero real ni se piden datos de tarjeta.</p>
    <dl>
      <dt>Detalle</dt><dd>${escapeHtml(preference.title)}</dd>
      <dt>Total</dt><dd class="total">${clp(preference.amount)}</dd>
      <dt>Orden</dt><dd>${escapeHtml(preference.externalReference)}</dd>
    </dl>
    <div class="acciones">${action('pagar', 'Pagar', 'principal')}${action('rechazar', 'Rechazar el pago', 'secundario')}${action('volver', 'Volver sin pagar', 'enlace')}
    </div>
  </main>
</body>
</html>`
}

const STYLES = `
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#eef2fb;color:#1a1c24;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{width:100%;max-width:440px;background:#fff;border-radius:16px;padding:32px 28px;box-shadow:0 8px 24px rgba(22,40,90,.12)}
.etiqueta{display:inline-block;margin:0 0 8px;padding:2px 10px;border-radius:999px;background:#fff4cc;color:#5c4400;font-size:13px;font-weight:600}
h1{margin:0 0 8px;font-size:24px;line-height:1.25}
.aviso{margin:0 0 20px;color:#454955;font-size:14px}
dl{display:grid;grid-template-columns:auto 1fr;gap:6px 16px;margin:0 0 24px;padding:16px;border-radius:12px;background:#f5f7fc}
dt{color:#454955;font-size:14px}
dd{margin:0;text-align:right;font-weight:600;overflow-wrap:anywhere}
.total{font-size:20px}
.acciones{display:grid;gap:10px}
form{margin:0}
button{width:100%;min-height:48px;border-radius:12px;font:inherit;font-weight:600;cursor:pointer}
button:focus-visible{outline:3px solid #1d4ed8;outline-offset:2px}
.principal{border:0;background:#1d4ed8;color:#fff}
.secundario{border:1px solid #9aa3b5;background:#fff;color:#1a1c24}
.enlace{border:0;background:transparent;color:#1d4ed8;text-decoration:underline}
`

/** Rutas de la página de demostración. Se montan solo si la pasarela es la de demostración. */
export function demoMercadoPagoRouter(gateway: DemoMercadoPagoGateway, appOrigin: string): Router {
  const router = Router()
  router.use(express.urlencoded({ extended: false, limit: '10kb' }))

  // La API sirve JSON con `default-src 'none'`; esta página necesita su hoja de estilos y enviar formularios.
  const formTargets = ["'self'", new URL(appOrigin).origin].join(' ')
  router.use((_req, res, next) => {
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'none'; style-src 'self'; form-action ${formTargets}; base-uri 'none'; frame-ancestors 'none'`,
    )
    next()
  })

  router.get('/estilos.css', (_req, res) => {
    res.type('text/css').send(STYLES)
  })

  router.get('/', (req, res) => {
    const id = req.query.preferencia
    const preference = typeof id === 'string' ? gateway.preference(id) : undefined
    if (!preference) {
      res.status(404).type('text/plain').send('Pago de demostración desconocido')
      return
    }
    res.type('html').send(page(preference))
  })

  router.post('/resultado', (req, res) => {
    const body = req.body as Record<string, unknown>
    const id = typeof body.preferencia === 'string' ? body.preferencia : ''
    const preference = gateway.preference(id)
    if (!preference) {
      res.status(404).type('text/plain').send('Pago de demostración desconocido')
      return
    }
    const target = new URL(preference.returnUrl)
    target.searchParams.set('external_reference', preference.externalReference)
    target.searchParams.set('preference_id', preference.id)
    if (body.accion === 'pagar' || body.accion === 'rechazar') {
      const payment = gateway.pay(id, body.accion)
      target.searchParams.set('payment_id', payment.id)
      target.searchParams.set('collection_id', payment.id)
      target.searchParams.set('status', payment.status)
      target.searchParams.set('collection_status', payment.status)
    } else {
      // Como Checkout Pro al tocar "Volver al sitio" sin pagar.
      target.searchParams.set('payment_id', 'null')
      target.searchParams.set('status', 'null')
    }
    res.redirect(303, target.toString())
  })
  return router
}
