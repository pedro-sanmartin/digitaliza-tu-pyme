<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Phone } from '@lucide/vue'
import type { PublicFooterLinks } from './types'

/**
 * Footer del shell público según el mockup de la landing (spec 1A-1). Los enlaces de contacto y redes
 * llegan por props y solo se muestran los que existen (decisión 3.a).
 */
const props = withDefaults(defineProps<{ links: PublicFooterLinks; cookiePreferences?: boolean }>(), { cookiePreferences: false })
defineEmits<{ 'cookie-preferences': [] }>()

const hasSocial = computed(() => Boolean(props.links.instagram || props.links.facebook || props.links.whatsapp))

const textLink =
  'inline-flex min-h-11 items-center rounded-sm font-label text-label-md text-on-surface-variant transition-colors duration-state-change ease-state-change hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
const roundLink =
  'inline-flex size-11 items-center justify-center rounded-full transition-colors duration-state-change ease-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
</script>

<template>
  <footer class="border-t border-outline-variant bg-surface-container py-gutter-xl">
    <div
      class="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-gutter-lg px-page-margin md:flex-row md:px-gutter-xl"
    >
      <nav aria-label="Enlaces legales" class="flex flex-wrap items-center justify-center gap-x-gutter-lg">
        <RouterLink to="/terminos" :class="textLink">Términos</RouterLink>
        <RouterLink to="/privacidad" :class="textLink">Privacidad</RouterLink>
        <a v-if="links.contact" :href="links.contact" :class="textLink">Contacto</a>
        <button v-if="cookiePreferences" type="button" :class="[textLink, 'cursor-pointer']" @click="$emit('cookie-preferences')">
          Preferencias de cookies
        </button>
      </nav>

      <div v-if="hasSocial" class="flex flex-col items-center gap-gutter-xs">
        <div class="flex items-center gap-gutter-md">
          <a
            v-if="links.instagram"
            :href="links.instagram"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Instagram de DigitalizaTuPyme (se abre en otra pestaña)"
            :class="[roundLink, 'border border-outline-variant bg-surface text-primary hover:bg-accent']"
          >
            <svg class="size-[18px]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" stroke-width="2" />
              <circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="2" />
              <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
            </svg>
          </a>
          <a
            v-if="links.facebook"
            :href="links.facebook"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Facebook de DigitalizaTuPyme (se abre en otra pestaña)"
            :class="[roundLink, 'border border-outline-variant bg-surface text-primary hover:bg-accent']"
          >
            <svg class="size-[18px]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M15 3H12C9.79 3 8 4.79 8 7V10H5V14H8V21H12V14H15L16 10H12V7C12 6.45 12.45 6 13 6H15V3Z"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </a>
          <a
            v-if="links.whatsapp"
            :href="links.whatsapp"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Soporte por WhatsApp (se abre en otra pestaña)"
            :class="[roundLink, 'bg-secondary text-on-secondary shadow-sm hover:bg-secondary-container']"
          >
            <Phone class="size-5" aria-hidden="true" />
          </a>
        </div>
        <span v-if="links.whatsapp" class="font-label text-label-sm text-on-surface-variant" aria-hidden="true">
          Soporte por WhatsApp
        </span>
      </div>

      <p class="text-center font-body text-body-sm text-on-surface-variant">
        Hecho con <span role="img" aria-label="amor">❤️</span> en Chile
      </p>
    </div>
  </footer>
</template>
