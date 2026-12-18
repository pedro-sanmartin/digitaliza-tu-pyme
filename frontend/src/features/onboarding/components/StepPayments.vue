<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'
import { CircleAlert } from '@lucide/vue'
import { PAYMENT_METHODS, storeApi, type PaymentMethod, type Store } from '@/features/store'
import { useStepForm, type SaveMode } from '../composables/useStepForm'
import { validatePayments } from '../lib/validation'
import FormAlert from './FormAlert.vue'
import StepActions from './StepActions.vue'

/** Paso 4 (D-22; decisión 3 de 1B-1): cómo recibe los pagos. Al menos una forma para terminar. */
const props = defineProps<{ store: Store }>()
const emit = defineEmits<{ saved: [store: Store, mode: SaveMode] }>()

const options = Object.entries(PAYMENT_METHODS).map(([value, label]) => ({ value: value as PaymentMethod, label }))
const HINTS: Record<PaymentMethod, string> = {
  efectivo: 'Al retirar o al recibir el pedido.',
  transferencia: 'Tus clientes te transfieren a tu cuenta.',
  a_coordinar: 'Acuerdas el pago con cada cliente por WhatsApp.',
}

const methods = ref<PaymentMethod[]>([...props.store.paymentMethods])

const formEl = useTemplateRef<HTMLElement>('formEl')
const alertEl = useTemplateRef<InstanceType<typeof FormAlert>>('alertEl')
const { submitting, fieldErrors, formError, submit, clearError } = useStepForm<'paymentMethods'>({
  form: formEl,
  focusAlert: () => alertEl.value?.focus(),
  serverFields: { paymentMethods: 'paymentMethods' },
})

watch(methods, () => clearError('paymentMethods'))

async function save(mode: SaveMode): Promise<void> {
  let saved: Store | undefined
  const errors = mode === 'continue' ? validatePayments(methods.value) : {}
  const ok = await submit(mode, errors, async () => {
    saved = await storeApi.savePayments({ paymentMethods: methods.value, complete: mode === 'continue' })
  })
  if (ok && saved) emit('saved', saved, mode)
}
</script>

<template>
  <div class="flex flex-col gap-gutter-lg">
    <div class="flex flex-col gap-gutter-sm">
      <h1 data-step-heading tabindex="-1" class="font-headline text-headline-md text-on-surface focus-visible:outline-none">
        ¿Cómo te pagan tus clientes?
      </h1>
      <p class="font-body text-body-md text-on-surface-variant">Elige una o más formas. Las verán al hacer un pedido.</p>
    </div>

    <FormAlert v-if="formError" ref="alertEl" :message="formError" />

    <form ref="formEl" class="flex flex-col gap-gutter-lg" novalidate aria-label="Formas de pago" @submit.prevent="save('continue')">
      <fieldset class="flex flex-col gap-gutter-sm" :aria-describedby="fieldErrors.paymentMethods ? 'payments-error' : undefined">
        <legend class="mb-gutter-sm font-label text-label-md text-on-surface">
          Formas de pago<span class="text-error" aria-hidden="true"> *</span>
        </legend>
        <label
          v-for="option in options"
          :key="option.value"
          :class="[
            'flex min-h-11 cursor-pointer items-start gap-gutter-sm rounded-md border p-gutter-md',
            'transition-colors duration-state-change ease-state-change',
            methods.includes(option.value) ? 'border-primary bg-accent' : 'border-outline-variant bg-surface hover:border-outline',
          ]"
        >
          <input
            v-model="methods"
            type="checkbox"
            name="paymentMethods"
            :value="option.value"
            :aria-labelledby="`payment-${option.value}-label`"
            :aria-invalid="fieldErrors.paymentMethods ? 'true' : undefined"
            :aria-describedby="fieldErrors.paymentMethods ? `payment-${option.value}-hint payments-error` : `payment-${option.value}-hint`"
            class="mt-0.5 size-5 shrink-0 cursor-pointer accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          />
          <span class="flex flex-col">
            <span :id="`payment-${option.value}-label`" class="font-label text-label-lg text-on-surface">{{ option.label }}</span>
            <span :id="`payment-${option.value}-hint`" class="font-body text-body-sm text-on-surface-variant">
              {{ HINTS[option.value] }}
            </span>
          </span>
        </label>
        <p v-if="fieldErrors.paymentMethods" id="payments-error" class="flex items-center gap-gutter-xs font-body text-body-sm text-error">
          <CircleAlert class="size-4 shrink-0" aria-hidden="true" />
          <span>{{ fieldErrors.paymentMethods }}</span>
        </p>
      </fieldset>
      <StepActions :submitting="submitting" continue-label="Terminar y ver mi tienda" @later="save('later')" />
    </form>
  </div>
</template>
