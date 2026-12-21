<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { CircleCheck, Headset, Pointer, Star, Store, Wallet } from '@lucide/vue'
import { STORE_HOME } from '@/app/navigation'
import { focusAnchorTarget, scrollBehavior } from '@/app/router/effects'
import { AppButton } from '@/shared/ui'
import { useSessionStore } from '@/stores/session'
import RegisterForm from '../components/RegisterForm.vue'
import hero600 from '../assets/hero-600.webp'
import hero1200 from '../assets/hero-1200.webp'

/** Landing pública (pantalla P1, spec 1A-1): hero, beneficios, testimonio, registro y footer (layout). */
const session = useSessionStore()
// Al eliminar la cuenta (spec 4D-1) se vuelve aquí con `?cuenta=eliminada`.
const route = useRoute()
const accountDeleted = computed(() => route.query.cuenta === 'eliminada')

const BENEFITS = [
  {
    icon: Pointer,
    title: 'Fácil de usar',
    text: 'Sube fotos desde tu celular, pon tus precios y comparte tu catálogo por WhatsApp en pocos pasos.',
  },
  {
    icon: Wallet,
    title: 'Precios accesibles',
    text: 'Comienza gratis y elige un plan pensado para pymes chilenas cuando tu negocio esté listo para crecer.',
  },
  {
    icon: Headset,
    title: 'Soporte en español',
    text: 'Te acompañamos paso a paso con ayuda cercana en tu idioma, sin palabras difíciles ni respuestas automáticas.',
  },
] as const

/** Enlaces dentro de la página: baja a la sección y lleva el foco (al primer campo, si es el registro). */
function goTo(id: string): void {
  document.getElementById(id)?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })
  focusAnchorTarget(id)
}

const anchorButton =
  'inline-flex min-h-14 items-center justify-center gap-gutter-sm rounded-md px-gutter-lg py-gutter-md text-center font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
</script>

<template>
  <div v-if="accountDeleted" class="bg-accent">
    <p
      role="status"
      class="mx-auto flex w-full max-w-6xl items-center gap-gutter-sm px-page-margin py-gutter-md font-body text-body-md text-on-accent md:px-gutter-xl"
      data-account-deleted
    >
      <CircleCheck class="size-5 shrink-0" aria-hidden="true" />
      Tu cuenta fue eliminada. Borramos tus datos personales; gracias por haber usado DigitalizaTuPyme.
    </p>
  </div>
  <!-- 1. Hero -->
  <section class="bg-surface py-section-sm md:py-section-lg" aria-labelledby="hero-title">
    <div class="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-gutter-xl px-page-margin md:px-gutter-xl lg:grid-cols-12">
      <div class="flex flex-col gap-gutter-lg lg:col-span-6">
        <div class="flex flex-col gap-gutter-md">
          <h1 id="hero-title" class="font-headline text-titulo-principal-mobile text-balance text-primary md:text-titulo-principal">
            Tu tienda en línea en 30 minutos
          </h1>
          <p class="max-w-prose font-body text-body-lg text-pretty text-on-surface-variant">
            Sin conocimientos técnicos. Sin complicaciones.
          </p>
        </div>
        <div class="flex flex-col items-stretch gap-gutter-md sm:flex-row sm:items-center">
          <a
            href="#registro"
            :class="[anchorButton, 'border-2 border-transparent bg-secondary text-on-secondary shadow-sm hover:bg-secondary-container']"
            @click.prevent="goTo('registro')"
          >
            Crear mi tienda gratis
          </a>
          <a
            href="#beneficios"
            :class="[anchorButton, 'border-2 border-primary bg-surface text-primary hover:bg-accent']"
            @click.prevent="goTo('beneficios')"
          >
            Ver cómo funciona
          </a>
        </div>
      </div>
      <div class="lg:col-span-6">
        <div class="relative rounded-xl bg-accent p-gutter-md shadow-sm md:p-gutter-lg">
          <span
            class="absolute top-gutter-lg right-gutter-lg z-10 inline-flex items-center rounded-full bg-secondary px-gutter-md py-gutter-xs font-label text-label-sm text-on-secondary shadow-sm"
          >
            Gratis para empezar
          </span>
          <img
            :src="hero1200"
            :srcset="`${hero600} 600w, ${hero1200} 1200w`"
            sizes="(min-width: 1152px) 528px, (min-width: 1024px) 45vw, 90vw"
            width="1200"
            height="896"
            fetchpriority="high"
            decoding="async"
            alt="Emprendedora sonriendo mientras muestra su tienda en línea en el celular"
            class="h-auto w-full rounded-lg object-cover"
          />
        </div>
      </div>
    </div>
  </section>

  <!-- 2. Beneficios -->
  <section id="beneficios" class="scroll-mt-gutter-md bg-surface-container py-section-sm md:py-section-lg" aria-labelledby="beneficios-title">
    <div class="mx-auto flex w-full max-w-6xl flex-col gap-gutter-xl px-page-margin md:px-gutter-xl">
      <div class="flex max-w-2xl flex-col gap-gutter-sm">
        <h2 id="beneficios-title" class="font-headline text-subtitulo-mobile text-balance text-primary md:text-subtitulo">
          Pensado para tu negocio
        </h2>
        <p class="font-body text-body-md text-pretty text-on-surface-variant">
          Empieza a vender por internet hoy mismo con herramientas simples y claras.
        </p>
      </div>
      <ul class="grid grid-cols-1 items-stretch gap-gutter-lg md:grid-cols-3">
        <li
          v-for="benefit in BENEFITS"
          :key="benefit.title"
          class="flex h-full flex-col gap-gutter-md rounded-lg border border-outline-variant bg-surface p-gutter-lg shadow-sm"
        >
          <div class="flex size-12 shrink-0 items-center justify-center rounded-md bg-accent text-on-accent">
            <component :is="benefit.icon" class="size-6" aria-hidden="true" />
          </div>
          <h3 class="font-headline text-title-lg text-on-surface">{{ benefit.title }}</h3>
          <p class="font-body text-body-md text-pretty text-on-surface-variant">{{ benefit.text }}</p>
        </li>
      </ul>
    </div>
  </section>

  <!-- 3. Testimonio (decisión 2.a: es de ejemplo y lo dice) -->
  <section class="bg-surface pt-section-sm md:pt-section-lg" aria-labelledby="testimonio-title">
    <div class="mx-auto w-full max-w-4xl px-page-margin md:px-gutter-xl">
      <h2 id="testimonio-title" class="sr-only">Testimonio de ejemplo</h2>
      <figure class="flex flex-col gap-gutter-md rounded-xl bg-accent p-gutter-lg shadow-sm md:p-gutter-xl">
        <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div class="flex items-center gap-gutter-xs text-secondary" role="img" aria-label="Calificación: 5 de 5 estrellas">
            <Star v-for="n in 5" :key="n" class="size-6 fill-current" aria-hidden="true" />
          </div>
          <span
            class="inline-flex items-center rounded-full border border-outline bg-surface px-gutter-md py-gutter-xs font-label text-label-sm text-on-surface-variant"
          >
            Testimonio de ejemplo
          </span>
        </div>
        <blockquote class="font-body text-body-lg text-pretty text-on-surface">
          <p>
            “Antes anotaba mis pedidos en un cuaderno y perdía ventas. Con DigitalizaTuPyme organizo todo desde mi
            celular.”
          </p>
        </blockquote>
        <figcaption class="flex items-center gap-gutter-md pt-gutter-xs">
          <span
            class="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary font-headline text-title-md text-on-primary"
            aria-hidden="true"
          >
            MC
          </span>
          <span class="font-label text-label-lg text-on-accent">María C., Emprendedora de panadería artesanal</span>
        </figcaption>
      </figure>
    </div>
  </section>

  <!-- 4. Registro -->
  <section id="registro" class="scroll-mt-gutter-md bg-surface py-section-sm md:py-section-lg" aria-labelledby="registro-title">
    <div class="mx-auto flex w-full max-w-6xl justify-center px-page-margin md:px-gutter-xl">
      <div
        class="flex w-full max-w-md flex-col gap-gutter-lg rounded-xl border border-outline-variant bg-surface p-gutter-lg shadow-md md:p-gutter-xl"
      >
        <template v-if="session.isAuthenticated">
          <header class="flex flex-col gap-gutter-xs text-center">
            <h2 id="registro-title" class="font-headline text-headline-md text-balance text-primary">Ya tienes tu cuenta</h2>
            <p class="font-body text-body-sm text-pretty text-on-surface-variant">
              Tu sesión está iniciada. Sigue administrando tu tienda.
            </p>
          </header>
          <AppButton size="lg" block :icon="Store" :to="STORE_HOME">Ir a mi tienda</AppButton>
        </template>
        <template v-else>
          <header class="flex flex-col gap-gutter-xs text-center">
            <h2 id="registro-title" class="font-headline text-headline-md text-balance text-primary">Crea tu tienda gratis hoy</h2>
            <p class="font-body text-body-sm text-pretty text-on-surface-variant">
              Solo necesitas tu nombre y tu correo para dar el primer paso.
            </p>
          </header>
          <RegisterForm />
          <footer class="border-t border-outline-variant pt-gutter-sm text-center">
            <RouterLink
              to="/login"
              class="inline-flex min-h-11 items-center rounded-sm font-label text-label-md text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
            >
              ¿Ya tienes cuenta? Inicia sesión
            </RouterLink>
          </footer>
        </template>
      </div>
    </div>
  </section>
</template>
