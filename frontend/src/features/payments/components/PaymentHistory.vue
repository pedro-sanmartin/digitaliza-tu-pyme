<script setup lang="ts">
import { computed } from 'vue'
import { formatCLP } from '@/shared/lib/format'
import { AppBadge } from '@/shared/ui'
import { monthsLabel, paymentDateTime, STATUS_LABELS, STATUS_TONES } from '../lib/payments'
import type { Payment } from '../api/payments.api'
import { usePayments } from '../queries'

/** "Tus pagos" en "Mi plan" (spec 4B-1): los 20 más recientes. Solo aparece cuando la tienda tiene pagos. */
const payments = usePayments()
const list = computed(() => payments.data.value ?? [])
const detailOf = (payment: Payment): string =>
  payment.cardLast4
    ? `${paymentDateTime(payment.createdAt)} · Tarjeta terminada en ${payment.cardLast4}`
    : paymentDateTime(payment.createdAt)
</script>

<template>
  <section
    v-if="list.length > 0"
    class="flex flex-col gap-gutter-sm border-t border-outline-variant pt-gutter-md"
    aria-labelledby="tus-pagos"
    data-payment-history
  >
    <h3 id="tus-pagos" class="font-headline text-title-md text-on-surface">Tus pagos</h3>
    <ul class="flex flex-col divide-y divide-outline-variant">
      <li
        v-for="payment in list"
        :key="payment.id"
        class="flex flex-wrap items-center justify-between gap-gutter-sm py-gutter-sm"
        :data-payment="payment.status"
      >
        <div class="flex min-w-0 flex-col">
          <p class="font-label text-label-lg text-on-surface">
            Plan Emprendedor · {{ monthsLabel(payment.months) }} · {{ formatCLP(payment.amountClp) }}
          </p>
          <p class="font-body text-body-sm text-on-surface-variant">{{ detailOf(payment) }}</p>
        </div>
        <AppBadge :tone="STATUS_TONES[payment.status]">{{ STATUS_LABELS[payment.status] }}</AppBadge>
      </li>
    </ul>
  </section>
</template>
