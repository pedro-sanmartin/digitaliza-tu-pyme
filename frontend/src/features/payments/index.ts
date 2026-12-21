// Pago de la suscripción con WebPay Plus (spec 4B-1): contratos, consultas, textos y componentes de "Mi plan".
export * from './api/payments.api'
export * from './queries'
export { monthsLabel, parseReturnResult, returnMessage, totalText } from './lib/payments'
export { default as PlanCheckout } from './components/PlanCheckout.vue'
export { default as PaymentResult } from './components/PaymentResult.vue'
export { default as PaymentHistory } from './components/PaymentHistory.vue'
