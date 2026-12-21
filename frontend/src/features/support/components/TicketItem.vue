<script setup lang="ts">
import { MessageSquareReply } from '@lucide/vue'
import { AppBadge } from '@/shared/ui'
import { TICKET_STATUSES, type Ticket } from '../api/support.api'
import { formatTicketDate, STATUS_TONE } from '../lib/support'

/**
 * Un ticket con su estado y la respuesta del equipo (spec 4D-1). El texto se muestra como texto (nunca HTML) y
 * respeta los saltos de línea.
 */
defineProps<{ ticket: Ticket }>()
</script>

<template>
  <article class="flex flex-col gap-gutter-sm rounded-md border border-outline-variant bg-surface p-gutter-md" data-ticket>
    <div class="flex flex-wrap items-start justify-between gap-gutter-sm">
      <div class="flex min-w-0 flex-col gap-gutter-xs">
        <h4 class="font-label text-label-lg font-semibold break-words text-on-surface">{{ ticket.subject }}</h4>
        <p class="font-body text-body-sm text-on-surface-variant">
          {{ ticket.category.label }} · <time :datetime="ticket.createdAt">{{ formatTicketDate(ticket.createdAt) }}</time>
        </p>
      </div>
      <AppBadge :tone="STATUS_TONE[ticket.status]" data-ticket-status>{{ TICKET_STATUSES[ticket.status] }}</AppBadge>
    </div>
    <p class="font-body text-body-md break-words whitespace-pre-line text-on-surface">{{ ticket.description }}</p>
    <div v-if="ticket.reply" class="flex flex-col gap-gutter-xs rounded-md bg-accent p-gutter-md" data-ticket-reply>
      <p class="inline-flex items-center gap-gutter-xs font-label text-label-md font-semibold text-on-accent">
        <MessageSquareReply class="size-4 shrink-0" aria-hidden="true" />
        Respuesta del equipo
        <template v-if="ticket.repliedAt">
          · <time :datetime="ticket.repliedAt">{{ formatTicketDate(ticket.repliedAt) }}</time>
        </template>
      </p>
      <p class="font-body text-body-md break-words whitespace-pre-line text-on-accent">{{ ticket.reply }}</p>
    </div>
  </article>
</template>
