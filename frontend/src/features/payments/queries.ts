import { useMutation, useQuery } from '@tanstack/vue-query'
import { paymentsApi } from './api/payments.api'

/** Pagos de la tienda en la caché de TanStack Query (D-15, spec 4B-1). */
export const PAYMENTS_KEY = ['payments'] as const

export function usePayments() {
  return useQuery({ queryKey: PAYMENTS_KEY, queryFn: () => paymentsApi.list() })
}

/** Crea el pago en el servidor; el componente envía después el formulario a WebPay. */
export function useStartWebpay() {
  return useMutation({ mutationFn: (months: number) => paymentsApi.startWebpay(months) })
}
