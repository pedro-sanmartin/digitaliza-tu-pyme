<script setup lang="ts">
import { computed } from 'vue'
import { Mail, MessageCircle } from '@lucide/vue'
import { ApiError } from '@/app/http'
import { formatCLP, formatNumber } from '@/shared/lib/format'
import { AppButton, AppDialog, ErrorState, SkeletonBlock, StatusChip } from '@/shared/ui'
import type { OrderDetail, TargetStatus } from '../api/orders.api'
import type { ActionError } from './ConfirmStatusDialog.vue'
import { ACTION_LABELS, CHANNEL_LABELS, formatOrderDateTime, formatPhone, whatsappLink } from '../lib/orders'
import { useOrder } from '../queries'

/**
 * Detalle del pedido (spec 3A-2, alcance 4), abierto con `?pedido=<id>`: datos, contacto con el
 * cliente (decisión 4) y las transiciones que permite la API, incluida Cancelar.
 */
const props = defineProps<{
  orderId: string | null
  busy?: boolean
  error?: ActionError | null
  /** Resultado del último cambio hecho desde el detalle (el aviso de la página queda detrás del modal). */
  notice?: string | null
}>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ action: [order: OrderDetail, target: TargetStatus] }>()

const { data: order, isPending, isError, error: loadError, isFetching, refetch } = useOrder(() => props.orderId)

const notFound = computed(() => loadError.value instanceof ApiError && loadError.value.status === 404)
const title = computed(() => (order.value ? `Pedido ${order.value.orderCode}` : notFound.value ? 'Pedido no encontrado' : 'Pedido'))
const whatsapp = computed(() => whatsappLink(order.value?.customer.phone ?? null))

/**
 * Cancelar primero y el avance al final: la fila de acciones lo deja a la derecha desde tablet y
 * arriba en móvil (columna invertida).
 */
const actions = computed(() => {
  const transitions = order.value?.transitions ?? []
  return [...transitions.filter((target) => target === 'cancelado'), ...transitions.filter((target) => target !== 'cancelado')]
})

const rowClasses = 'flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-gutter-md'
</script>

<template>
  <AppDialog v-model:open="open" :title="title">
    <SkeletonBlock v-if="isPending" :lines="5" label="Cargando pedido…" />
    <p v-else-if="notFound" class="font-body text-body-md text-on-surface-variant">
      No encontramos ese pedido. Puede que el enlace esté incompleto o que sea de otra tienda.
    </p>
    <ErrorState v-else-if="isError" :retrying="isFetching" @retry="refetch()" />
    <div v-else-if="order" class="flex flex-col gap-gutter-md" data-order-detail>
      <div class="flex flex-wrap items-center gap-gutter-sm">
        <StatusChip kind="order" :status="order.status" />
        <span class="font-body text-body-sm text-on-surface-variant">{{ CHANNEL_LABELS[order.channel] }}</span>
      </div>

      <dl class="flex flex-col gap-gutter-sm font-body text-body-md">
        <div :class="rowClasses">
          <dt class="text-on-surface-variant">Recibido</dt>
          <dd class="text-on-surface">{{ formatOrderDateTime(order.createdAt) }}</dd>
        </div>
        <div v-if="order.deliveredAt" :class="rowClasses">
          <dt class="text-on-surface-variant">Entregado</dt>
          <dd class="text-on-surface">{{ formatOrderDateTime(order.deliveredAt) }}</dd>
        </div>
        <div :class="rowClasses">
          <dt class="text-on-surface-variant">Cliente</dt>
          <dd class="break-words text-on-surface">{{ order.customer.name }}</dd>
        </div>
        <div v-if="order.customer.phone" :class="rowClasses">
          <dt class="text-on-surface-variant">Teléfono</dt>
          <dd class="font-mono text-on-surface">{{ formatPhone(order.customer.phone) }}</dd>
        </div>
        <div v-if="order.customer.email" :class="rowClasses">
          <dt class="text-on-surface-variant">Correo</dt>
          <dd class="break-all text-on-surface">{{ order.customer.email }}</dd>
        </div>
      </dl>

      <div v-if="whatsapp || order.customer.email" class="flex flex-wrap gap-gutter-sm">
        <AppButton v-if="whatsapp" variant="secondary" :icon="MessageCircle" :href="whatsapp">Escribir por WhatsApp</AppButton>
        <a
          v-if="order.customer.email"
          :href="`mailto:${order.customer.email}`"
          class="inline-flex min-h-11 items-center gap-gutter-xs rounded-md px-gutter-md font-label text-label-lg text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Mail class="size-5" aria-hidden="true" />
          Escribir un correo
        </a>
      </div>

      <section aria-label="Productos del pedido" class="flex flex-col gap-gutter-sm">
        <h3 class="font-label text-label-lg text-on-surface">Productos</h3>
        <p v-if="order.lines.length === 0" class="font-body text-body-md text-on-surface-variant">Este pedido no tiene productos.</p>
        <ul v-else class="flex flex-col divide-y divide-outline-variant rounded-md border border-outline-variant">
          <li
            v-for="line in order.lines"
            :key="line.productId"
            class="flex items-start justify-between gap-gutter-md px-gutter-md py-gutter-sm font-body text-body-md"
          >
            <span class="min-w-0 break-words text-on-surface">
              {{ formatNumber(line.quantity) }} × {{ line.name }}
              <span class="block text-body-sm text-on-surface-variant">{{ formatCLP(line.unitPriceClp) }} c/u</span>
            </span>
            <span class="shrink-0 font-mono text-on-surface tabular-nums">{{ formatCLP(line.subtotalClp) }}</span>
          </li>
        </ul>
        <p class="flex justify-between gap-gutter-md font-label text-title-md text-on-surface">
          <span>Total</span>
          <span class="font-mono tabular-nums">{{ formatCLP(order.totalClp) }}</span>
        </p>
      </section>

      <p role="status" tabindex="-1" data-order-notice :class="notice ? 'rounded-md border border-secondary bg-surface p-gutter-md font-body text-body-md text-on-surface' : 'sr-only'">
        {{ notice ?? '' }}
      </p>
      <div v-if="error" role="alert" class="rounded-md border border-error bg-surface p-gutter-md font-body text-body-md text-error">
        <p>{{ error.message }}</p>
        <ul v-if="error.items.length > 0" class="mt-gutter-xs list-disc pl-gutter-lg">
          <li v-for="item in error.items" :key="item">{{ item }}</li>
        </ul>
      </div>
    </div>

    <template v-if="order && actions.length > 0" #actions>
      <AppButton
        v-for="target in actions"
        :key="target"
        :variant="target === 'cancelado' ? 'ghost' : 'primary'"
        :disabled="busy"
        @click="emit('action', order, target)"
      >
        {{ ACTION_LABELS[target] }}
      </AppButton>
    </template>
  </AppDialog>
</template>
