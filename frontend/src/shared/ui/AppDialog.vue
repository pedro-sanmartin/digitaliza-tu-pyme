<script setup lang="ts">
import { onBeforeUnmount, useId, useTemplateRef, watch } from 'vue'
import { X } from '@lucide/vue'

/**
 * Diálogo modal (spec 2A-2) sobre `<dialog>` nativo: el navegador atrapa el foco, cierra con Escape
 * y devuelve el foco al elemento que lo abrió. Se controla con `v-model:open`.
 */
withDefaults(
  defineProps<{
    title: string
    description?: string
  }>(),
  { description: undefined },
)

const open = defineModel<boolean>('open', { default: false })
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const id = useId()
const titleId = `dialog-${id}-title`
const descriptionId = `dialog-${id}-description`

function sync(value: boolean): void {
  const element = dialog.value
  if (!element) return
  if (value && !element.open) {
    // jsdom (pruebas unitarias) no implementa showModal.
    if (typeof element.showModal === 'function') element.showModal()
    else element.setAttribute('open', '')
  } else if (!value && element.open) {
    if (typeof element.close === 'function') element.close()
    else element.removeAttribute('open')
  }
}

watch(open, sync, { flush: 'post' })
watch(dialog, () => sync(open.value))
onBeforeUnmount(() => sync(false))

/** Escape o "Cerrar": el `close` nativo actualiza el modelo. */
function onClose(): void {
  open.value = false
}

/** Clic en el fondo (fuera del contenido) cierra. */
function onBackdrop(event: MouseEvent): void {
  if (event.target === dialog.value) open.value = false
}

</script>

<template>
  <dialog
    ref="dialog"
    :aria-labelledby="titleId"
    :aria-describedby="description ? descriptionId : undefined"
    class="m-auto w-[calc(100%-2*var(--spacing-page-margin))] max-w-lg rounded-xl border border-outline-variant bg-surface p-0 text-on-surface shadow-lg backdrop:bg-on-surface/40"
    @close="onClose"
    @click="onBackdrop"
  >
    <div v-if="open" class="flex flex-col gap-gutter-lg p-gutter-lg">
      <div class="flex items-start justify-between gap-gutter-md">
        <div class="flex flex-col gap-gutter-xs">
          <h2 :id="titleId" class="font-headline text-title-lg text-on-surface">{{ title }}</h2>
          <p v-if="description" :id="descriptionId" class="font-body text-body-md text-on-surface-variant">
            {{ description }}
          </p>
        </div>
        <button
          type="button"
          aria-label="Cerrar"
          class="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-on-surface-variant transition-colors duration-state-change ease-state-change hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary"
          @click="open = false"
        >
          <X class="size-5" aria-hidden="true" />
        </button>
      </div>
      <slot />
      <div v-if="$slots.actions" class="flex flex-col-reverse gap-gutter-sm sm:flex-row sm:justify-end">
        <slot name="actions" />
      </div>
    </div>
  </dialog>
</template>
