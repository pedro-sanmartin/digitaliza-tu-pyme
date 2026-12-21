<script setup lang="ts">
import { ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { Save } from '@lucide/vue'
import { ApiError } from '@/app/http'
import { AppButton, AppDialog, SelectField, TextareaField } from '@/shared/ui'
import { supportApi, TICKET_STATUSES, type InboxTicket, type TicketStatus } from '../api/support.api'
import { formatTicketDate, REPLY_MAX, validateReply } from '../lib/support'
import { INBOX_KEY } from '../queries'

/**
 * Responder un ticket y cambiarle el estado (spec 4D-1, alcance 9). Resolver exige una respuesta; el emprendedor
 * la ve en `/cuenta`.
 */
const props = defineProps<{ ticket: InboxTicket | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [message: string] }>()

const statuses = Object.entries(TICKET_STATUSES).map(([value, label]) => ({ value, label }))
const queryClient = useQueryClient()

const status = ref<string>('abierto')
const reply = ref('')
const saving = ref(false)
const errors = ref<{ status?: string; reply?: string; form?: string }>({})

watch(open, (value) => {
  if (value && props.ticket) {
    status.value = props.ticket.status
    reply.value = props.ticket.reply ?? ''
    errors.value = {}
  }
})
watch([status, reply], () => (errors.value = {}))

async function save(): Promise<void> {
  const ticket = props.ticket
  if (!ticket || saving.value) return
  const next = status.value as TicketStatus
  errors.value = validateReply(next, reply.value)
  if (errors.value.reply) return
  saving.value = true
  try {
    const text = reply.value.trim()
    await supportApi.updateTicket(ticket.id, { status: next, ...(text && { reply: text }) })
    await queryClient.invalidateQueries({ queryKey: INBOX_KEY })
    open.value = false
    emit('saved', `Guardamos el ticket "${ticket.subject}".`)
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 422) {
      errors.value = { reply: cause.fieldError('reply'), status: cause.fieldError('status') }
      if (!errors.value.reply && !errors.value.status) errors.value = { form: cause.detail }
    } else {
      errors.value = { form: cause instanceof ApiError ? cause.detail : 'Tuvimos un problema. Intenta nuevamente.' }
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="ticket?.subject ?? 'Ticket'">
    <template v-if="ticket">
      <dl class="grid gap-gutter-sm font-body text-body-sm sm:grid-cols-2">
        <div>
          <dt class="text-on-surface-variant">Tienda</dt>
          <dd class="text-on-surface">{{ ticket.store.name }}</dd>
        </div>
        <div>
          <dt class="text-on-surface-variant">Contacto</dt>
          <dd class="break-all text-on-surface">{{ ticket.contact.name }} · {{ ticket.contact.email }}</dd>
        </div>
        <div>
          <dt class="text-on-surface-variant">Tema</dt>
          <dd class="text-on-surface">{{ ticket.category.label }}</dd>
        </div>
        <div>
          <dt class="text-on-surface-variant">Recibido</dt>
          <dd class="text-on-surface">{{ formatTicketDate(ticket.createdAt) }}</dd>
        </div>
      </dl>
      <p class="max-h-48 overflow-y-auto rounded-md bg-surface-container p-gutter-md font-body text-body-md break-words whitespace-pre-line text-on-surface">
        {{ ticket.description }}
      </p>
      <form id="ticket-form" class="flex flex-col gap-gutter-md" novalidate @submit.prevent="save">
        <SelectField v-model="status" label="Estado" name="ticketStatus" :options="statuses" required :error="errors.status" />
        <TextareaField
          v-model="reply"
          label="Respuesta para el emprendedor"
          name="reply"
          :rows="4"
          :maxlength="REPLY_MAX"
          hint="La verá en Mi cuenta. Para resolver el ticket, la respuesta es obligatoria."
          :error="errors.reply"
        />
        <p v-if="errors.form" role="alert" class="font-body text-body-sm text-error">{{ errors.form }}</p>
      </form>
    </template>
    <template #actions>
      <AppButton variant="ghost" @click="open = false">Cancelar</AppButton>
      <AppButton type="submit" form="ticket-form" :icon="Save" :loading="saving">Guardar</AppButton>
    </template>
  </AppDialog>
</template>
