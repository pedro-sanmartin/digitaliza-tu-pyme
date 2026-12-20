<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { AppButton, AppDialog, TextareaField } from '@/shared/ui'
import type { OrderLinePreview } from '../api/orders.api'
import { dispatchPreview, REASON_MAX } from '../lib/orders'

/**
 * Confirmación de los cambios que no se deshacen (decisión 1): despachar muestra lo que se
 * descontará del stock; cancelar pide un motivo opcional de hasta 160 caracteres.
 */
export interface ConfirmTarget {
  orderCode: string
  lines: OrderLinePreview[]
  target: 'despachado' | 'cancelado'
}

export interface ActionError {
  message: string
  /** Un mensaje por producto que falta (409 al despachar). */
  items: string[]
}

const props = defineProps<{ pending: ConfirmTarget | null; busy?: boolean; error?: ActionError | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ confirm: [reason: string | null] }>()

const reason = ref('')
watch(open, (value) => {
  if (value) reason.value = ''
})

const dispatching = computed(() => props.pending?.target === 'despachado')
const title = computed(() =>
  props.pending ? `${dispatching.value ? 'Despachar' : 'Cancelar'} el pedido ${props.pending.orderCode}` : 'Confirmar',
)
const description = computed(() => {
  if (!props.pending) return undefined
  if (dispatching.value) {
    return props.pending.lines.length > 0 ? dispatchPreview(props.pending.lines) : 'Este pedido no tiene productos que descontar.'
  }
  return 'El pedido quedará cancelado y no podrás volver a activarlo.'
})
const reasonError = computed(() => (reason.value.trim().length > REASON_MAX ? `Máximo ${REASON_MAX} caracteres.` : undefined))

function confirm(): void {
  if (props.busy || reasonError.value) return
  const text = reason.value.trim()
  emit('confirm', dispatching.value || text === '' ? null : text)
}
</script>

<template>
  <AppDialog v-model:open="open" :title="title" :description="description">
    <form id="confirm-status-form" class="flex flex-col gap-gutter-md" novalidate @submit.prevent="confirm">
      <TextareaField
        v-if="pending?.target === 'cancelado'"
        v-model="reason"
        label="Motivo (opcional)"
        :hint="`Queda en el historial del pedido. Hasta ${REASON_MAX} caracteres.`"
        :error="reasonError"
        :rows="3"
        :maxlength="REASON_MAX"
        name="motivo"
      />
      <div v-if="error" role="alert" class="rounded-md border border-error bg-surface p-gutter-md font-body text-body-md text-error">
        <p>{{ error.message }}</p>
        <ul v-if="error.items.length > 0" class="mt-gutter-xs list-disc pl-gutter-lg">
          <li v-for="item in error.items" :key="item">{{ item }}</li>
        </ul>
      </div>
    </form>
    <template #actions>
      <AppButton variant="ghost" :disabled="busy" @click="open = false">Volver</AppButton>
      <AppButton
        type="submit"
        form="confirm-status-form"
        :variant="dispatching ? 'primary' : 'danger'"
        :loading="busy"
      >
        {{ dispatching ? 'Sí, despachar' : 'Sí, cancelar pedido' }}
      </AppButton>
    </template>
  </AppDialog>
</template>
