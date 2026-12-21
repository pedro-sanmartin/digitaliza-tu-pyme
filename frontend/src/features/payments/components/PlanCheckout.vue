<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { CreditCard, Wallet } from '@lucide/vue'
import { ApiError } from '@/app/http'
import { advancedPlanOf, useMySubscription, usePlans } from '@/features/plans'
import { AppButton } from '@/shared/ui'
import type { PaymentGateway } from '../api/payments.api'
import { gatewayDown, goToCheckout, monthsLabel, PAYABLE_MONTHS, submitToWebpay, totalText } from '../lib/payments'
import { useStartMercadoPago, useStartWebpay } from '../queries'

/**
 * Contratar o renovar el Plan Emprendedor con WebPay (spec 4B-1) o Mercado Pago (4C-1). Aparece en el plan
 * gratuito y en el Emprendedor con fecha de término; no en el Emprendedor sin término (la demo). El monto lo
 * calcula el servidor: aquí solo se muestra.
 */
const mine = useMySubscription()
const plans = usePlans()
const startWebpay = useStartWebpay()
const startMercadoPago = useStartMercadoPago()

const advanced = computed(() => advancedPlanOf(plans.data.value))
const mode = computed<'contratar' | 'renovar' | null>(() => {
  const data = mine.data.value
  if (!data || !advanced.value) return null
  if (data.plan.monthlyPriceClp === 0) return 'contratar'
  return data.plan.code === advanced.value.code && data.subscription.endsAt !== null ? 'renovar' : null
})

const months = ref<number>(1)
/** La pasarela elegida: su botón carga mientras se crea el pago y el navegador se va. */
const busy = ref<PaymentGateway | null>(null)
const error = ref<string | null>(null)

// Si la persona vuelve con "Atrás" desde WebPay, el navegador restaura la página desde su caché: el botón
// deja de cargar para poder pagar otra vez.
const resetOnRestore = (event: PageTransitionEvent) => {
  if (event.persisted) busy.value = null
}
onMounted(() => window.addEventListener('pageshow', resetOnRestore))
onBeforeUnmount(() => window.removeEventListener('pageshow', resetOnRestore))

const radioClasses =
  'flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-gutter-sm rounded-md border border-outline bg-surface px-gutter-md font-label text-label-lg text-on-surface transition-colors duration-state-change ease-state-change has-checked:border-primary has-checked:bg-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary'

async function pay(gateway: PaymentGateway): Promise<void> {
  if (busy.value) return
  error.value = null
  busy.value = gateway
  try {
    if (gateway === 'webpay') {
      const { url, token } = await startWebpay.mutateAsync(months.value)
      submitToWebpay(url, token)
    } else {
      const { url } = await startMercadoPago.mutateAsync(months.value)
      goToCheckout(url)
    }
  } catch (cause) {
    busy.value = null
    // El cliente HTTP no muestra el detalle de los 5xx: el 502 es "la pasarela no respondió".
    if (cause instanceof ApiError && cause.status === 502) error.value = gatewayDown(gateway)
    else error.value = cause instanceof ApiError && cause.status < 500 ? cause.detail : 'No pudimos iniciar el pago. Intenta de nuevo en unos minutos.'
  }
}
</script>

<template>
  <form
    v-if="mode && advanced"
    class="flex flex-col gap-gutter-md border-t border-outline-variant pt-gutter-md"
    aria-labelledby="pagar-plan"
    data-plan-checkout
    @submit.prevent="pay('webpay')"
  >
    <h3 id="pagar-plan" class="font-headline text-title-md text-on-surface">
      {{ mode === 'contratar' ? 'Contratar el Plan Emprendedor' : 'Renovar tu Plan Emprendedor' }}
    </h3>
    <p v-if="mode === 'renovar'" class="font-body text-body-md text-on-surface-variant">
      Los meses que pagues se suman desde el término de tu plan actual: no pierdes ningún día.
    </p>
    <fieldset class="flex flex-col gap-gutter-sm">
      <legend class="mb-gutter-xs font-label text-label-lg text-on-surface">¿Por cuántos meses?</legend>
      <div class="grid grid-cols-2 gap-gutter-sm sm:grid-cols-4">
        <label v-for="option in PAYABLE_MONTHS" :key="option" :class="radioClasses">
          <input
            v-model="months"
            type="radio"
            name="meses"
            :value="option"
            class="size-5 shrink-0 cursor-pointer accent-primary focus-visible:outline-none"
          />
          {{ monthsLabel(option) }}
        </label>
      </div>
    </fieldset>
    <p class="font-body text-body-lg text-on-surface" aria-live="polite" data-checkout-total>
      Total: <strong class="font-semibold">{{ totalText(advanced.monthlyPriceClp, months) }}</strong>
    </p>
    <p v-if="error" role="alert" class="font-body text-body-md text-error" data-checkout-error>{{ error }}</p>
    <div class="flex flex-col gap-gutter-sm">
      <div class="flex flex-col gap-gutter-sm sm:flex-row sm:flex-wrap">
        <AppButton type="submit" :icon="CreditCard" :loading="busy === 'webpay'" :disabled="busy === 'mercadopago'">
          Pagar con WebPay
        </AppButton>
        <AppButton
          type="button"
          variant="secondary"
          :icon="Wallet"
          :loading="busy === 'mercadopago'"
          :disabled="busy === 'webpay'"
          @click="pay('mercadopago')"
        >
          Pagar con Mercado Pago
        </AppButton>
      </div>
      <p class="font-body text-body-sm text-on-surface-variant">
        Pagos de prueba (Transbank en integración y Mercado Pago de demostración): no se cobra dinero real.
      </p>
    </div>
  </form>
</template>
