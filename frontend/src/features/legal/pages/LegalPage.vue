<script setup lang="ts">
import { computed } from 'vue'
import { FileClock, Info } from '@lucide/vue'
import type { LegalDocument } from '../content/types'

/**
 * Página de un texto legal (spec 1A-1, alcance 4). Sin texto, avisa que está en preparación;
 * con un texto de demostración (D-27), avisa al inicio que no tiene validez legal.
 */
const props = defineProps<{ doc: LegalDocument }>()

const ready = computed(() => props.doc.sections.length > 0)

const updatedLabel = computed(() => {
  if (!props.doc.updatedAt) return ''
  const date = new Date(`${props.doc.updatedAt}T12:00:00`)
  return new Intl.DateTimeFormat('es-CL', { dateStyle: 'long' }).format(date)
})
</script>

<template>
  <article class="mx-auto flex w-full max-w-3xl flex-col gap-gutter-lg">
    <header class="flex flex-col gap-gutter-xs">
      <h1 class="font-headline text-subtitulo-mobile text-primary md:text-subtitulo">{{ doc.title }}</h1>
      <p v-if="ready && updatedLabel" class="font-body text-body-sm text-on-surface-variant">
        Última actualización: {{ updatedLabel }}
      </p>
      <p
        v-if="ready && doc.demo"
        data-legal-demo
        class="mt-gutter-xs flex items-start gap-gutter-sm rounded-md bg-accent p-gutter-md font-body text-body-sm text-on-accent"
      >
        <Info class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <span>Texto de demostración: no fue revisado por un abogado y no tiene validez legal.</span>
      </p>
    </header>

    <template v-if="ready">
      <section v-for="section in doc.sections" :key="section.heading" class="flex flex-col gap-gutter-sm">
        <h2 class="font-headline text-title-lg text-on-surface">{{ section.heading }}</h2>
        <p
          v-for="(paragraph, index) in section.paragraphs"
          :key="index"
          class="max-w-prose font-body text-body-md text-pretty text-on-surface-variant"
        >
          {{ paragraph }}
        </p>
      </section>
    </template>

    <div
      v-else
      role="status"
      class="flex items-start gap-gutter-md rounded-lg border border-outline-variant bg-surface p-gutter-lg shadow-sm"
    >
      <FileClock class="mt-0.5 size-6 shrink-0 text-primary" aria-hidden="true" />
      <div class="flex flex-col gap-gutter-xs">
        <p class="font-headline text-title-md text-on-surface">Texto en preparación</p>
        <p class="font-body text-body-md text-pretty text-on-surface-variant">
          Estamos terminando este documento. Estará publicado aquí antes del lanzamiento de DigitalizaTuPyme.
        </p>
      </div>
    </div>
  </article>
</template>
