<script setup lang="ts">
import { computed, useAttrs, useId } from 'vue'
import { ChevronDown, CircleAlert } from '@lucide/vue'

/** Lista desplegable nativa con la misma etiqueta, ayuda y error que InputField (spec 1B-2: rubro). */

defineOptions({ inheritAttrs: false })

export interface SelectOption {
  value: string
  label: string
}

const props = withDefaults(
  defineProps<{
    label: string
    options: readonly SelectOption[]
    /** Primera opción vacía, p. ej. "Selecciona un rubro". */
    placeholder?: string
    hint?: string
    error?: string
    required?: boolean
    disabled?: boolean
    id?: string
  }>(),
  { placeholder: undefined, hint: undefined, error: undefined, required: false, disabled: false, id: undefined },
)

const model = defineModel<string>({ default: '' })

const attrs = useAttrs()
const generatedId = useId()
const selectId = computed(() => props.id ?? `select-${generatedId}`)
const hintId = computed(() => `${selectId.value}-hint`)
const errorId = computed(() => `${selectId.value}-error`)

const describedBy = computed(() => {
  const ids: string[] = []
  if (props.hint) ids.push(hintId.value)
  if (props.error) ids.push(errorId.value)
  return ids.length > 0 ? ids.join(' ') : undefined
})

const selectAttrs = computed(() => {
  const rest: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(attrs)) {
    if (key !== 'class') rest[key] = value
  }
  return rest
})
</script>

<template>
  <div :class="['flex w-full min-w-0 flex-col gap-gutter-xs', attrs.class]">
    <label :for="selectId" class="font-label text-label-md text-on-surface">
      {{ label }}<span v-if="required" class="text-error" aria-hidden="true"> *</span>
    </label>
    <div class="relative">
      <select
        :id="selectId"
        v-model="model"
        v-bind="selectAttrs"
        :required="required"
        :disabled="disabled"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="describedBy"
        :class="[
          'min-h-11 w-full cursor-pointer appearance-none rounded-md border bg-surface py-gutter-sm pr-11 pl-gutter-md',
          'font-body text-body-md transition-[border-color,box-shadow] duration-state-change ease-state-change',
          'focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-surface-container disabled:opacity-60',
          error ? 'border-error focus-visible:ring-error' : 'border-outline focus-visible:border-primary focus-visible:ring-primary',
          model ? 'text-on-surface' : 'text-on-surface-variant',
        ]"
      >
        <option v-if="placeholder" value="" disabled>{{ placeholder }}</option>
        <option v-for="option in options" :key="option.value" :value="option.value" class="text-on-surface">
          {{ option.label }}
        </option>
      </select>
      <ChevronDown
        class="pointer-events-none absolute top-1/2 right-gutter-md size-5 -translate-y-1/2 text-on-surface-variant"
        aria-hidden="true"
      />
    </div>
    <p v-if="hint" :id="hintId" class="font-body text-body-sm text-on-surface-variant">{{ hint }}</p>
    <p v-if="error" :id="errorId" class="flex items-center gap-gutter-xs font-body text-body-sm text-error">
      <CircleAlert class="size-4 shrink-0" aria-hidden="true" />
      <span>{{ error }}</span>
    </p>
  </div>
</template>
