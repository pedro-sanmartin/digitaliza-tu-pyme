<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { LifeBuoy, Send } from '@lucide/vue'
import { FormAlert, useStepForm } from '@/features/onboarding'
import { AppButton, AppCard, EmptyState, ErrorState, InputField, SelectField, SkeletonBlock, TextareaField } from '@/shared/ui'
import { supportApi, TICKET_CATEGORIES, type Ticket, type TicketCategory } from '../api/support.api'
import { DESCRIPTION_MAX, SUBJECT_MAX, validateTicket, type TicketForm } from '../lib/support'
import { MY_TICKETS_KEY, useMyTickets } from '../queries'
import TicketItem from './TicketItem.vue'

/**
 * "Soporte" en `/cuenta` (spec 4D-1, alcance 7): "Pedir ayuda" y los tickets con su estado y respuesta.
 * Los avisos son solo dentro de la app (D-17).
 */
const categories = Object.entries(TICKET_CATEGORIES).map(([value, label]) => ({ value, label }))
const empty = (): TicketForm => ({ subject: '', category: '', description: '' })

const tickets = useMyTickets()
const queryClient = useQueryClient()
const formOpen = ref(false)
const sent = ref(false)
const form = ref<TicketForm>(empty())

const formEl = useTemplateRef<HTMLElement>('formEl')
const alertEl = useTemplateRef<InstanceType<typeof FormAlert>>('alertEl')
const { submitting, fieldErrors, formError, submit, clearError } = useStepForm<keyof TicketForm>({
  form: formEl,
  focusAlert: () => alertEl.value?.focus(),
  serverFields: { subject: 'subject', category: 'category', description: 'description' },
})
watch(() => form.value.subject, () => clearError('subject'))
watch(() => form.value.category, () => clearError('category'))
watch(() => form.value.description, () => clearError('description'))

async function openForm(): Promise<void> {
  formOpen.value = true
  sent.value = false
  await nextTick()
  formEl.value?.querySelector<HTMLElement>('input')?.focus()
}

async function send(): Promise<void> {
  const ok = await submit('continue', validateTicket(form.value), async () => {
    const ticket = await supportApi.createTicket({
      subject: form.value.subject.trim(),
      category: form.value.category as TicketCategory,
      description: form.value.description.trim(),
    })
    queryClient.setQueryData<Ticket[]>(MY_TICKETS_KEY, (current) => [ticket, ...(current ?? [])])
  })
  if (ok) {
    form.value = empty()
    formOpen.value = false
    sent.value = true
  }
}
</script>

<template>
  <AppCard as="section" padding="lg" aria-labelledby="cuenta-soporte" class="flex flex-col gap-gutter-md">
    <div class="flex flex-wrap items-start justify-between gap-gutter-md">
      <div class="flex flex-col gap-gutter-xs">
        <h2 id="cuenta-soporte" class="font-headline text-title-lg text-on-surface">Soporte</h2>
        <p class="font-body text-body-md text-on-surface-variant">¿Tienes un problema o una duda? Te respondemos aquí mismo.</p>
      </div>
      <AppButton v-if="!formOpen" variant="secondary" :icon="LifeBuoy" @click="openForm">Pedir ayuda</AppButton>
    </div>

    <p v-if="sent" role="status" class="rounded-md bg-accent px-gutter-md py-gutter-sm font-body text-body-md text-on-accent">
      Recibimos tu mensaje. Te responderemos en esta misma sección.
    </p>

    <template v-if="formOpen">
      <FormAlert v-if="formError" ref="alertEl" :message="formError" />
      <form ref="formEl" class="flex flex-col gap-gutter-md" novalidate aria-label="Pedir ayuda" @submit.prevent="send">
        <div class="grid gap-gutter-md sm:grid-cols-2">
          <InputField
            v-model="form.subject"
            label="Asunto"
            name="subject"
            :maxlength="SUBJECT_MAX"
            placeholder="Ej: No puedo subir fotos"
            required
            :error="fieldErrors.subject"
          />
          <SelectField
            v-model="form.category"
            label="Tema"
            name="ticketCategory"
            placeholder="Elige un tema"
            :options="categories"
            required
            :error="fieldErrors.category"
          />
        </div>
        <TextareaField
          v-model="form.description"
          label="¿Qué pasa?"
          name="description"
          :maxlength="DESCRIPTION_MAX"
          hint="Cuéntanos qué intentabas hacer y qué viste."
          required
          :error="fieldErrors.description"
        />
        <div class="flex flex-wrap gap-gutter-sm">
          <AppButton type="submit" :icon="Send" :loading="submitting !== null">Enviar</AppButton>
          <AppButton variant="ghost" @click="formOpen = false">Cancelar</AppButton>
        </div>
      </form>
    </template>

    <SkeletonBlock v-if="tickets.isPending.value" :lines="2" label="Cargando tus solicitudes…" />
    <ErrorState
      v-else-if="tickets.isError.value"
      title="No pudimos cargar tus solicitudes"
      :retrying="tickets.isFetching.value"
      @retry="tickets.refetch()"
    />
    <template v-else-if="tickets.data.value">
      <EmptyState
        v-if="tickets.data.value.length === 0 && !formOpen"
        :icon="LifeBuoy"
        title="Aún no nos has escrito"
        description="Cuando pidas ayuda, verás aquí tu solicitud y nuestra respuesta."
      />
      <div v-else-if="tickets.data.value.length > 0" class="flex flex-col gap-gutter-sm">
        <h3 class="font-label text-label-md text-on-surface-variant">Tus solicitudes</h3>
        <ul class="flex flex-col gap-gutter-sm" aria-label="Tus solicitudes de soporte">
          <li v-for="ticket in tickets.data.value" :key="ticket.id"><TicketItem :ticket="ticket" /></li>
        </ul>
      </div>
    </template>
  </AppCard>
</template>
