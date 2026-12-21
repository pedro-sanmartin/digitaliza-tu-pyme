<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Inbox as InboxIcon, MessageSquareReply } from '@lucide/vue'
import { AppBadge, AppButton, AppCard, EmptyState, ErrorState, SkeletonBlock } from '@/shared/ui'
import { TICKET_STATUSES, type InboxFilter, type InboxTicket } from '../api/support.api'
import NpsSummaryCard from '../components/NpsSummaryCard.vue'
import TicketDialog from '../components/TicketDialog.vue'
import { formatTicketDate, inboxFilterOf, STATUS_TONE } from '../lib/support'
import { useInbox } from '../queries'

/**
 * Bandeja de soporte (spec 4D-1, alcance 9; D-10) para `admin_plataforma`: el NPS, el filtro por estado en la URL
 * (`?estado=`) y los tickets. Abiertos primero los más antiguos (los que más esperan).
 */
const route = useRoute()
const router = useRouter()
const filter = computed<InboxFilter>(() => inboxFilterOf(route.query.estado))
const inbox = useInbox(filter)

const FILTERS: { value: InboxFilter; label: string }[] = [
  { value: 'abierto', label: 'Abiertos' },
  { value: 'en_curso', label: 'En curso' },
  { value: 'resuelto', label: 'Resueltos' },
  { value: 'todos', label: 'Todos' },
]

function countOf(value: InboxFilter): number | null {
  const counts = inbox.data.value?.counts
  if (!counts) return null
  return value === 'todos' ? counts.abierto + counts.en_curso + counts.resuelto : counts[value]
}

function setFilter(value: InboxFilter): void {
  void router.replace({ query: value === 'abierto' ? {} : { estado: value } })
}

const selected = ref<InboxTicket | null>(null)
const dialogOpen = ref(false)
const flash = ref<string | null>(null)

function openTicket(ticket: InboxTicket): void {
  selected.value = ticket
  flash.value = null
  dialogOpen.value = true
}
</script>

<template>
  <NpsSummaryCard />

  <AppCard as="section" padding="lg" aria-labelledby="inbox-title" class="flex flex-col gap-gutter-md">
    <h2 id="inbox-title" class="font-headline text-title-lg text-on-surface">Tickets</h2>
    <nav aria-label="Filtrar tickets por estado" class="flex flex-wrap gap-gutter-sm">
      <button
        v-for="option in FILTERS"
        :key="option.value"
        type="button"
        :aria-pressed="filter === option.value"
        :class="[
          'inline-flex min-h-11 cursor-pointer items-center gap-gutter-sm rounded-full border px-gutter-md font-label text-label-lg',
          'transition-colors duration-state-change ease-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
          filter === option.value ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant bg-surface text-on-surface hover:border-outline',
        ]"
        @click="setFilter(option.value)"
      >
        {{ option.label }}
        <span v-if="countOf(option.value) !== null" class="tabular-nums">({{ countOf(option.value) }})</span>
      </button>
    </nav>

    <p v-if="flash" role="status" class="rounded-md bg-accent px-gutter-md py-gutter-sm font-body text-body-md text-on-accent">{{ flash }}</p>

    <SkeletonBlock v-if="inbox.isPending.value" :lines="3" label="Cargando los tickets…" />
    <ErrorState
      v-else-if="inbox.isError.value"
      title="No pudimos cargar los tickets"
      :retrying="inbox.isFetching.value"
      @retry="inbox.refetch()"
    />
    <template v-else-if="inbox.data.value">
      <EmptyState
        v-if="inbox.data.value.tickets.length === 0"
        :icon="InboxIcon"
        title="No hay tickets en este estado"
        description="Cuando un emprendedor pida ayuda, aparecerá aquí."
      />
      <ul v-else class="flex flex-col gap-gutter-sm" aria-label="Tickets de soporte">
        <li
          v-for="ticket in inbox.data.value.tickets"
          :key="ticket.id"
          class="flex flex-col gap-gutter-sm rounded-md border border-outline-variant bg-surface p-gutter-md md:flex-row md:items-center md:justify-between"
          data-inbox-ticket
        >
          <div class="flex min-w-0 flex-col gap-gutter-xs">
            <div class="flex flex-wrap items-center gap-gutter-sm">
              <h3 class="font-label text-label-lg font-semibold break-words text-on-surface">{{ ticket.subject }}</h3>
              <AppBadge :tone="STATUS_TONE[ticket.status]">{{ TICKET_STATUSES[ticket.status] }}</AppBadge>
            </div>
            <p class="font-body text-body-sm text-on-surface-variant">
              {{ ticket.store.name }} · {{ ticket.category.label }} ·
              <time :datetime="ticket.createdAt">{{ formatTicketDate(ticket.createdAt) }}</time>
            </p>
            <p class="line-clamp-2 font-body text-body-md break-words text-on-surface">{{ ticket.description }}</p>
          </div>
          <AppButton variant="secondary" :icon="MessageSquareReply" class="shrink-0" @click="openTicket(ticket)">
            Responder<span class="sr-only"> el ticket «{{ ticket.subject }}»</span>
          </AppButton>
        </li>
      </ul>
    </template>
  </AppCard>

  <TicketDialog v-model:open="dialogOpen" :ticket="selected" @saved="flash = $event" />
</template>
