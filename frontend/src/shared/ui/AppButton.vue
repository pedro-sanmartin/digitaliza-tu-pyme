<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { LoaderCircle } from '@lucide/vue'
import type { IconComponent } from './types'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
type ButtonSize = 'md' | 'lg'

const props = withDefaults(
  defineProps<{
    /** primary = verde de conversión (una por vista) · secondary = borde azul · ghost · danger */
    variant?: ButtonVariant
    size?: ButtonSize
    icon?: IconComponent
    iconPosition?: 'left' | 'right'
    loading?: boolean
    disabled?: boolean
    block?: boolean
    type?: 'button' | 'submit' | 'reset'
    /** Si se indica, se renderiza como enlace del router (salvo deshabilitado o cargando). */
    to?: RouteLocationRaw
    /** Enlace externo (p. ej. WhatsApp): se abre en otra pestaña, sin acceso a esta (`noopener`). */
    href?: string
  }>(),
  {
    variant: 'primary',
    size: 'md',
    icon: undefined,
    iconPosition: 'left',
    loading: false,
    disabled: false,
    block: false,
    type: 'button',
    to: undefined,
    href: undefined,
  },
)

const emit = defineEmits<{ click: [event: MouseEvent] }>()

const inactive = computed(() => props.disabled || props.loading)
const isLink = computed(() => props.to !== undefined && !inactive.value)
const isExternal = computed(() => props.href !== undefined && !inactive.value)

const element = computed(() => {
  if (isLink.value) return { is: RouterLink, attrs: { to: props.to } }
  if (isExternal.value) return { is: 'a', attrs: { href: props.href, target: '_blank', rel: 'noopener noreferrer' } }
  return { is: 'button', attrs: { type: props.type, disabled: inactive.value } }
})

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-secondary text-on-secondary shadow-sm not-disabled:hover:bg-secondary-container',
  secondary: 'bg-surface text-primary border border-primary not-disabled:hover:bg-accent',
  ghost: 'bg-transparent text-primary not-disabled:hover:bg-accent',
  danger: 'bg-error text-on-error shadow-sm not-disabled:hover:brightness-90',
}

const sizeClasses: Record<ButtonSize, string> = {
  md: 'min-h-11 px-gutter-lg py-gutter-sm text-label-lg',
  lg: 'min-h-14 px-gutter-xl py-gutter-md text-title-md',
}

const iconSize = computed(() => (props.size === 'lg' ? 'size-6' : 'size-5'))

function onClick(event: MouseEvent): void {
  if (inactive.value) {
    event.preventDefault()
    return
  }
  emit('click', event)
}
</script>

<template>
  <component
    :is="element.is"
    v-bind="element.attrs"
    :aria-busy="loading || undefined"
    :class="[
      'inline-flex items-center justify-center gap-gutter-sm rounded-md font-label text-center',
      'cursor-pointer transition-[color,background-color,border-color,box-shadow,filter] duration-state-change ease-state-change',
      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
      'disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none',
      variantClasses[variant],
      sizeClasses[size],
      block ? 'flex w-full' : '',
    ]"
    @click="onClick"
  >
    <LoaderCircle
      v-if="loading"
      :class="[iconSize, 'shrink-0 animate-spin']"
      aria-hidden="true"
    />
    <component
      :is="icon"
      v-else-if="icon && iconPosition === 'left'"
      :class="[iconSize, 'shrink-0']"
      aria-hidden="true"
    />
    <span><slot /></span>
    <span v-if="loading" class="sr-only">Cargando</span>
    <span v-if="isExternal" class="sr-only">(se abre en otra pestaña)</span>
    <component
      :is="icon"
      v-if="icon && iconPosition === 'right' && !loading"
      :class="[iconSize, 'shrink-0']"
      aria-hidden="true"
    />
  </component>
</template>
