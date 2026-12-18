<script setup lang="ts">
import { computed, ref } from 'vue'
import { Copy, MessageCircle, PartyPopper } from '@lucide/vue'
import { storefrontUrl, whatsappShareUrl, type Store } from '@/features/store'
import { AppButton, AppCard } from '@/shared/ui'

/**
 * Dashboard al terminar el onboarding (spec 1B-2, decisión 6): enlace de la vitrina (`/t/:slug`, D-09)
 * para copiar o compartir por WhatsApp. "Ver mi vitrina" llega con la vitrina pública (3B-1).
 */
const props = defineProps<{ store: Store }>()

const url = computed(() => storefrontUrl(props.store.slug))
const shareUrl = computed(() => whatsappShareUrl(props.store.name, url.value))
const copyStatus = ref<'idle' | 'copied' | 'failed'>('idle')

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(url.value)
    copyStatus.value = 'copied'
  } catch {
    copyStatus.value = 'failed'
  }
}
</script>

<template>
  <AppCard as="section" aria-labelledby="store-ready-title">
    <div class="flex items-start gap-gutter-md">
      <span class="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container">
        <PartyPopper class="size-6" aria-hidden="true" />
      </span>
      <div class="flex min-w-0 flex-col gap-gutter-xs">
        <h2 id="store-ready-title" class="font-headline text-title-lg text-on-surface">¡Tu tienda está lista!</h2>
        <p class="font-body text-body-md text-on-surface-variant">
          {{
            store.activated
              ? 'Comparte este enlace con tus clientes para que vean tus productos y te hagan pedidos.'
              : 'Publica al menos un producto para que tus clientes lo vean.'
          }}
        </p>
      </div>
    </div>
    <div class="flex flex-col gap-gutter-xs">
      <label for="store-link" class="font-label text-label-md text-on-surface">Enlace de tu tienda</label>
      <input
        id="store-link"
        :value="url"
        readonly
        class="min-h-11 w-full min-w-0 rounded-md border border-outline bg-surface-container px-gutter-md font-mono text-mono-sm text-on-surface focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
        @focus="($event.target as HTMLInputElement).select()"
      />
    </div>
    <!-- Región viva siempre presente (para que se anuncie el cambio); vacía no ocupa espacio. -->
    <p
      aria-live="polite"
      :class="[
        'font-body text-body-sm',
        copyStatus === 'idle' ? 'sr-only' : '',
        copyStatus === 'failed' ? 'text-error' : 'text-on-surface-variant',
      ]"
    >
      <template v-if="copyStatus === 'copied'">Enlace copiado.</template>
      <template v-else-if="copyStatus === 'failed'">No pudimos copiarlo. Copia el enlace manualmente.</template>
    </p>
    <template #footer>
      <AppButton :icon="MessageCircle" :href="shareUrl">
        Compartir por WhatsApp
      </AppButton>
      <AppButton variant="secondary" :icon="Copy" @click="copy">Copiar enlace</AppButton>
    </template>
  </AppCard>
</template>
