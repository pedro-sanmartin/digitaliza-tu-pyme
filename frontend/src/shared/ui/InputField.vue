<script setup lang="ts">
import { computed, useAttrs, useId } from 'vue'
import { CircleAlert } from '@lucide/vue'
import type { IconComponent } from './types'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label: string
    type?: 'text' | 'email' | 'password' | 'tel' | 'url' | 'search' | 'number' | 'date'
    hint?: string
    error?: string
    /** Texto fijo antes del valor, p. ej. "+56". */
    prefix?: string
    icon?: IconComponent
    required?: boolean
    disabled?: boolean
    id?: string
  }>(),
  {
    type: 'text',
    hint: undefined,
    error: undefined,
    prefix: undefined,
    icon: undefined,
    required: false,
    disabled: false,
    id: undefined,
  },
)

const model = defineModel<string>({ default: '' })

const attrs = useAttrs()
const generatedId = useId()
const inputId = computed(() => props.id ?? `input-${generatedId}`)
const hintId = computed(() => `${inputId.value}-hint`)
const errorId = computed(() => `${inputId.value}-error`)

const describedBy = computed(() => {
  const ids: string[] = []
  if (props.hint) ids.push(hintId.value)
  if (props.error) ids.push(errorId.value)
  return ids.length > 0 ? ids.join(' ') : undefined
})

/** class va al contenedor; el resto de atributos (placeholder, autocomplete, name, inputmode…) al input. */
const inputAttrs = computed(() => {
  const rest: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(attrs)) {
    if (key !== 'class') rest[key] = value
  }
  return rest
})
</script>

<template>
  <div :class="['flex w-full min-w-0 flex-col gap-gutter-xs', attrs.class]">
    <!-- min-w-0 + input w-full: el ancho intrínseco del <input> (~20 caracteres) no debe ensanchar la grilla padre -->
    <label :for="inputId" class="font-label text-label-md text-on-surface">
      {{ label }}<span v-if="required" class="text-error" aria-hidden="true"> *</span>
    </label>
    <div
      :class="[
        'flex min-h-11 items-center gap-gutter-sm rounded-md border bg-surface px-gutter-md',
        'transition-[border-color,box-shadow] duration-state-change ease-state-change',
        'focus-within:ring-2 focus-within:ring-primary',
        error ? 'border-error focus-within:ring-error' : 'border-outline focus-within:border-primary',
        disabled ? 'cursor-not-allowed bg-surface-container opacity-60' : '',
      ]"
    >
      <component :is="icon" v-if="icon" class="size-5 shrink-0 text-on-surface-variant" aria-hidden="true" />
      <span v-if="prefix" class="shrink-0 font-body text-body-md text-on-surface-variant">{{ prefix }}</span>
      <input
        :id="inputId"
        v-model="model"
        v-bind="inputAttrs"
        :type="type"
        :required="required"
        :disabled="disabled"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="describedBy"
        class="w-full min-w-0 flex-1 bg-transparent py-gutter-sm font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus-visible:outline-none disabled:cursor-not-allowed"
      />
    </div>
    <p v-if="hint" :id="hintId" class="font-body text-body-sm text-on-surface-variant">{{ hint }}</p>
    <p v-if="error" :id="errorId" class="flex items-center gap-gutter-xs font-body text-body-sm text-error">
      <CircleAlert class="size-4 shrink-0" aria-hidden="true" />
      <span>{{ error }}</span>
    </p>
  </div>
</template>
