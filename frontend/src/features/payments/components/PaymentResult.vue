<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import { CircleAlert, CircleCheck, X } from '@lucide/vue'
import { MY_SUBSCRIPTION_KEY, useMySubscription } from '@/features/plans'
import { parseReturnResult, returnMessage, type ReturnResult } from '../lib/payments'
import { PAYMENTS_KEY } from '../queries'

/**
 * Resultado al volver de WebPay (spec 4B-1): `/cuenta?pago=…` muestra el mensaje, limpia la URL y vuelve a
 * pedir el plan (también los avisos de la campana) y los pagos. El resultado real lo decidió el servidor.
 */
const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const mine = useMySubscription()

const result = ref<ReturnResult | null>(null)

onMounted(() => {
  const parsed = parseReturnResult(route.query.pago)
  if (!parsed && route.query.pago === undefined) return
  result.value = parsed ?? 'error'
  const { pago: _pago, ...query } = route.query
  void router.replace({ query, hash: '#mi-plan' })
  void queryClient.invalidateQueries({ queryKey: MY_SUBSCRIPTION_KEY })
  void queryClient.invalidateQueries({ queryKey: PAYMENTS_KEY })
})

const approved = computed(() => result.value === 'aprobado')
const message = computed(() =>
  result.value ? returnMessage(result.value, approved.value ? (mine.data.value?.subscription.lastDay ?? null) : null) : '',
)
</script>

<template>
  <div
    v-if="result"
    :role="approved ? 'status' : 'alert'"
    :class="[
      'flex items-start gap-gutter-sm rounded-md border px-gutter-md py-gutter-sm font-body text-body-md',
      approved ? 'border-secondary bg-secondary-container text-on-secondary-container' : 'border-error text-error',
    ]"
    :data-payment-result="result"
  >
    <component :is="approved ? CircleCheck : CircleAlert" class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
    <p class="flex-1">{{ message }}</p>
    <button
      type="button"
      class="-m-1 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      aria-label="Cerrar el aviso del pago"
      @click="result = null"
    >
      <X class="size-5" aria-hidden="true" />
    </button>
  </div>
</template>
