<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { Bell, CalendarClock, ChevronRight, CircleCheck } from '@lucide/vue'
import { noticeText, useMySubscription } from '@/features/plans'
import { useMyStore } from '@/features/store'
import { formatNumber } from '@/shared/lib/format'
import { bellLines } from '../lib/inventory'
import { useInventoryAlerts } from '../queries'

/**
 * Campana de avisos en el header de la tienda (D-17, solo en la app): las alertas de stock (decisión 2.a
 * de 2B-2) y, desde 4A-1 (decisión 4), el aviso del plan por vencer o vencido, que lleva a "Mi plan".
 * Se consulta al entrar a cada pantalla; el stock, además, cada 60 s (decisión 4.a de 2B-2). Si una
 * consulta falla (p. ej. sin tienda) se muestra sin ese aviso y no interrumpe la pantalla.
 */
const route = useRoute()
const { data: store } = useMyStore()
const hasStore = computed(() => Boolean(store.value))
const { data, refetch } = useInventoryAlerts(hasStore)
const subscription = useMySubscription(hasStore)
const open = ref(false)
const panelId = `alertas-${useId()}`
const root = useTemplateRef<HTMLElement>('root')
const button = useTemplateRef<HTMLButtonElement>('button')

const planNotice = computed(() => {
  const current = subscription.data.value
  return current?.notice ? noticeText(current.notice, current.plan) : null
})
const total = computed(() => (data.value?.total ?? 0) + (planNotice.value ? 1 : 0))
const lines = computed(() => (data.value ? bellLines(data.value) : []))
const label = computed(() => (data.value || planNotice.value ? `Avisos: ${formatNumber(total.value)}` : 'Avisos'))
const badge = computed(() => (total.value > 99 ? '99+' : formatNumber(total.value)))

// Al entrar a otra pantalla: se cierra y se vuelve a consultar.
watch(
  () => route.fullPath,
  () => {
    open.value = false
    if (hasStore.value) {
      void refetch()
      void subscription.refetch()
    }
  },
)

function close(returnFocus: boolean): void {
  open.value = false
  if (returnFocus) button.value?.focus()
}

function onDocumentClick(event: MouseEvent): void {
  if (open.value && root.value && !root.value.contains(event.target as Node)) close(false)
}
document.addEventListener('click', onDocumentClick)
onBeforeUnmount(() => document.removeEventListener('click', onDocumentClick))

function toggle(): void {
  open.value = !open.value
  if (open.value && hasStore.value) {
    void refetch()
    void subscription.refetch()
  }
}
</script>

<template>
  <div ref="root" class="relative" @keydown.escape="open && close(true)">
    <button
      ref="button"
      type="button"
      :aria-label="label"
      :aria-expanded="open"
      :aria-controls="panelId"
      class="relative inline-flex size-11 cursor-pointer items-center justify-center rounded-md text-on-surface-variant transition-colors duration-state-change ease-state-change hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary"
      @click="toggle"
    >
      <Bell class="size-6" aria-hidden="true" />
      <span
        v-if="total > 0"
        aria-hidden="true"
        class="absolute top-1 right-1 inline-flex min-w-5 items-center justify-center rounded-full bg-error px-1 font-label text-label-sm text-on-error tabular-nums"
      >
        {{ badge }}
      </span>
    </button>

    <div
      v-show="open"
      :id="panelId"
      role="region"
      aria-label="Avisos"
      class="absolute right-0 z-40 mt-gutter-xs w-72 max-w-[calc(100vw-2*var(--spacing-page-margin))] rounded-lg border border-outline-variant bg-surface p-gutter-sm shadow-lg"
    >
      <template v-if="planNotice">
        <p class="px-gutter-sm py-gutter-xs font-label text-label-md text-on-surface-variant">Tu plan</p>
        <RouterLink
          :to="{ name: 'cuenta', hash: '#mi-plan' }"
          class="flex min-h-11 items-center justify-between gap-gutter-sm rounded-md px-gutter-sm py-gutter-xs font-body text-body-md text-on-surface transition-colors duration-state-change ease-state-change hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary"
          data-bell-plan
          @click="open = false"
        >
          <span class="flex items-start gap-gutter-sm">
            <CalendarClock class="mt-0.5 size-5 shrink-0 text-error" aria-hidden="true" />
            {{ planNotice }}
          </span>
          <ChevronRight class="size-5 shrink-0 text-on-surface-variant" aria-hidden="true" />
        </RouterLink>
      </template>
      <p class="px-gutter-sm py-gutter-xs font-label text-label-md text-on-surface-variant">Stock</p>
      <ul v-if="lines.length > 0" class="flex flex-col">
        <li v-for="line in lines" :key="line.filter">
          <RouterLink
            :to="{ name: 'inventario', query: { estado: line.filter } }"
            class="flex min-h-11 items-center justify-between gap-gutter-sm rounded-md px-gutter-sm font-body text-body-md text-on-surface transition-colors duration-state-change ease-state-change hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary"
            @click="open = false"
          >
            {{ line.label }}
            <ChevronRight class="size-5 text-on-surface-variant" aria-hidden="true" />
          </RouterLink>
        </li>
      </ul>
      <p v-else class="flex items-center gap-gutter-sm px-gutter-sm py-gutter-sm font-body text-body-md text-on-surface">
        <CircleCheck class="size-5 text-secondary" aria-hidden="true" />
        {{ data ? 'Todo tu stock está en orden.' : hasStore ? 'No pudimos revisar tu stock ahora.' : 'Crea tu tienda para ver tus alertas.' }}
      </p>
    </div>
  </div>
</template>
