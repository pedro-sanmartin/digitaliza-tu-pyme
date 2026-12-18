<script setup lang="ts">
import { computed, useAttrs, useId } from 'vue'
import { CircleAlert } from '@lucide/vue'

/** Texto de varias líneas con la misma etiqueta, ayuda y error que InputField (spec 2A-2: descripción). */

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label: string
    hint?: string
    error?: string
    rows?: number
    required?: boolean
    disabled?: boolean
    id?: string
  }>(),
  { hint: undefined, error: undefined, rows: 4, required: false, disabled: false, id: undefined },
)

const model = defineModel<string>({ default: '' })

const attrs = useAttrs()
const generatedId = useId()
const fieldId = computed(() => props.id ?? `textarea-${generatedId}`)
const hintId = computed(() => `${fieldId.value}-hint`)
const errorId = computed(() => `${fieldId.value}-error`)

const describedBy = computed(() => {
  const ids: string[] = []
  if (props.hint) ids.push(hintId.value)
  if (props.error) ids.push(errorId.value)
  return ids.length > 0 ? ids.join(' ') : undefined
})

const fieldAttrs = computed(() => {
  const rest: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(attrs)) {
    if (key !== 'class') rest[key] = value
  }
  return rest
})
</script>

<template>
  <div :class="['flex w-full min-w-0 flex-col gap-gutter-xs', attrs.class]">
    <label :for="fieldId" class="font-label text-label-md text-on-surface">
      {{ label }}<span v-if="required" class="text-error" aria-hidden="true"> *</span>
    </label>
    <textarea
      :id="fieldId"
      v-model="model"
      v-bind="fieldAttrs"
      :rows="rows"
      :required="required"
      :disabled="disabled"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
      :class="[
        'w-full min-w-0 resize-y rounded-md border bg-surface px-gutter-md py-gutter-sm font-body text-body-md text-on-surface',
        'placeholder:text-on-surface-variant transition-[border-color,box-shadow] duration-state-change ease-state-change',
        'focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-surface-container disabled:opacity-60',
        error ? 'border-error focus-visible:ring-error' : 'border-outline focus-visible:border-primary focus-visible:ring-primary',
      ]"
    ></textarea>
    <p v-if="hint" :id="hintId" class="font-body text-body-sm text-on-surface-variant">{{ hint }}</p>
    <p v-if="error" :id="errorId" class="flex items-center gap-gutter-xs font-body text-body-sm text-error">
      <CircleAlert class="size-4 shrink-0" aria-hidden="true" />
      <span>{{ error }}</span>
    </p>
  </div>
</template>
