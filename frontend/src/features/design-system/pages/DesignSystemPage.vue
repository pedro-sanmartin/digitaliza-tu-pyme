<script setup lang="ts">
import { onMounted, ref } from 'vue'
import {
  ArrowRight,
  ChartColumn,
  House,
  Package,
  Plus,
  ReceiptText,
  Search,
  ShoppingBag,
  Store,
  TriangleAlert,
  Wallet,
} from '@lucide/vue'
import {
  AppBadge,
  AppButton,
  AppCard,
  BottomNav,
  EmptyState,
  ErrorState,
  InputField,
  KpiCard,
  SelectField,
  SkeletonBlock,
  StatusChip,
  type NavItem,
  type OrderStatus,
  type StockStatus,
} from '@/shared/ui'
import { formatCLP } from '@/shared/lib/format'

/* Página solo de desarrollo (spec 0A-1): catálogo de tokens y componentes para revisión visual. */

interface ColorToken {
  name: string
  swatch: string
}

// Clases completas (Tailwind solo genera las que encuentra escritas).
const colors: ColorToken[] = [
  { name: 'primary', swatch: 'bg-primary' },
  { name: 'on-primary', swatch: 'bg-on-primary' },
  { name: 'primary-container', swatch: 'bg-primary-container' },
  { name: 'on-primary-container', swatch: 'bg-on-primary-container' },
  { name: 'secondary', swatch: 'bg-secondary' },
  { name: 'on-secondary', swatch: 'bg-on-secondary' },
  { name: 'secondary-container', swatch: 'bg-secondary-container' },
  { name: 'on-secondary-container', swatch: 'bg-on-secondary-container' },
  { name: 'accent', swatch: 'bg-accent' },
  { name: 'on-accent', swatch: 'bg-on-accent' },
  { name: 'surface', swatch: 'bg-surface' },
  { name: 'on-surface', swatch: 'bg-on-surface' },
  { name: 'surface-container-low', swatch: 'bg-surface-container-low' },
  { name: 'surface-container', swatch: 'bg-surface-container' },
  { name: 'surface-container-high', swatch: 'bg-surface-container-high' },
  { name: 'on-surface-variant', swatch: 'bg-on-surface-variant' },
  { name: 'outline', swatch: 'bg-outline' },
  { name: 'outline-variant', swatch: 'bg-outline-variant' },
  { name: 'error', swatch: 'bg-error' },
  { name: 'on-error', swatch: 'bg-on-error' },
]

// Valor real leído de las variables CSS de @theme (única fuente de verdad: main.css).
const colorValues = ref<Record<string, string>>({})
onMounted(() => {
  const styles = getComputedStyle(document.documentElement)
  const values: Record<string, string> = {}
  for (const color of colors) {
    values[color.name] = styles.getPropertyValue(`--color-${color.name}`).trim().toUpperCase()
  }
  colorValues.value = values
})

const typeScale = [
  { token: 'titulo-principal', spec: '48/56 · 700', classes: 'font-titulo text-titulo-principal' },
  { token: 'titulo-principal-mobile', spec: '32/40 · 700', classes: 'font-titulo text-titulo-principal-mobile' },
  { token: 'subtitulo', spec: '36/44 · 700', classes: 'font-titulo text-subtitulo' },
  { token: 'subtitulo-mobile', spec: '26/34 · 700', classes: 'font-titulo text-subtitulo-mobile' },
  { token: 'headline-md', spec: '24/32 · 600', classes: 'font-headline text-headline-md' },
  { token: 'title-lg', spec: '20/28 · 600', classes: 'font-headline text-title-lg' },
  { token: 'title-md', spec: '18/26 · 600', classes: 'font-body text-title-md' },
  { token: 'body-lg', spec: '18/28 · 400', classes: 'font-body text-body-lg' },
  { token: 'body-md', spec: '16/24 · 400', classes: 'font-body text-body-md' },
  { token: 'body-sm', spec: '14/20 · 400', classes: 'font-body text-body-sm' },
  { token: 'label-lg', spec: '16/24 · 600', classes: 'font-label text-label-lg' },
  { token: 'label-md', spec: '14/20 · 500', classes: 'font-label text-label-md' },
  { token: 'label-sm', spec: '12/16 · 500', classes: 'font-label text-label-sm' },
  { token: 'mono-sm', spec: '13/18 · 400', classes: 'font-mono text-mono-sm' },
]

const radii = [
  { token: 'sm · 8 px', classes: 'rounded-sm' },
  { token: 'md · 12 px', classes: 'rounded-md' },
  { token: 'lg · 16 px', classes: 'rounded-lg' },
  { token: 'xl · 24 px', classes: 'rounded-xl' },
  { token: 'full', classes: 'rounded-full' },
]

const spacing = [
  { token: 'gutter-xs · 4', classes: 'w-gutter-xs' },
  { token: 'gutter-sm · 8', classes: 'w-gutter-sm' },
  { token: 'gutter-md · 16', classes: 'w-gutter-md' },
  { token: 'gutter-lg · 24', classes: 'w-gutter-lg' },
  { token: 'gutter-xl · 32', classes: 'w-gutter-xl' },
  { token: 'section-sm · 48', classes: 'w-section-sm' },
  { token: 'section-lg · 80', classes: 'w-section-lg' },
  { token: 'page-margin · 20', classes: 'w-page-margin' },
]

const orderStatuses: OrderStatus[] = ['nuevo', 'en_preparacion', 'despachado', 'entregado', 'cancelado']
const stockStatuses: StockStatus[] = ['normal', 'bajo', 'agotado']

const navItems: NavItem[] = [
  { label: 'Inicio', icon: House, to: '/design-system' },
  { label: 'Productos', icon: Package, to: '/productos' },
  { label: 'Pedidos', icon: ReceiptText, to: '/pedidos' },
  { label: 'Reportes', icon: ChartColumn, to: '/reportes' },
]

// Demostraciones interactivas
const clicks = ref(0)
const loadingDemo = ref(false)
function simulateSave(): void {
  loadingDemo.value = true
  window.setTimeout(() => {
    loadingDemo.value = false
  }, 1500)
}

const businessName = ref('')
const phone = ref('')
const email = ref('rosa@correo')
const searchTerm = ref('')
const category = ref('')
const categoryOptions = [
  { value: 'panaderia', label: 'Panadería y pastelería' },
  { value: 'ropa', label: 'Ropa y accesorios' },
  { value: 'otro', label: 'Otro rubro' },
]

const retries = ref(0)
const retrying = ref(false)
function retry(): void {
  retrying.value = true
  window.setTimeout(() => {
    retrying.value = false
    retries.value += 1
  }, 1000)
}

const prices = [0, 1500, 9990, 1234567]
</script>

<template>
  <div class="min-h-screen bg-surface-container">
    <header class="border-b border-outline-variant bg-surface">
      <div class="mx-auto flex max-w-6xl flex-col gap-gutter-xs px-page-margin py-gutter-lg md:px-gutter-xl">
        <h1 class="font-titulo text-titulo-principal-mobile text-primary md:text-subtitulo">Sistema de diseño</h1>
        <p class="font-body text-body-md text-on-surface-variant">
          Tokens y componentes base de DigitalizaTuPyme. Esta página solo existe en desarrollo.
        </p>
      </div>
    </header>

    <main class="mx-auto flex max-w-6xl flex-col gap-gutter-xl px-page-margin py-gutter-xl md:px-gutter-xl">
      <!-- Colores -->
      <AppCard as="section" aria-labelledby="ds-colores">
        <h2 id="ds-colores" class="font-headline text-headline-md text-on-surface">Colores</h2>
        <ul class="grid grid-cols-2 gap-gutter-md sm:grid-cols-3 lg:grid-cols-5">
          <li v-for="color in colors" :key="color.name" class="flex flex-col gap-gutter-xs">
            <span :class="['h-14 rounded-md border border-outline-variant', color.swatch]" aria-hidden="true" />
            <span class="font-label text-label-md text-on-surface">{{ color.name }}</span>
            <span class="font-mono text-mono-sm text-on-surface-variant">{{ colorValues[color.name] }}</span>
          </li>
        </ul>
      </AppCard>

      <!-- Tipografía -->
      <AppCard as="section" aria-labelledby="ds-tipografia">
        <h2 id="ds-tipografia" class="font-headline text-headline-md text-on-surface">Tipografía</h2>
        <p class="font-body text-body-sm text-on-surface-variant">
          Instrument Sans en títulos · Poppins en cuerpo, etiquetas y botones · Spline Sans Mono en números de referencia.
        </p>
        <ul class="flex flex-col divide-y divide-outline-variant">
          <li
            v-for="item in typeScale"
            :key="item.token"
            class="flex flex-col gap-gutter-xs py-gutter-sm md:flex-row md:items-baseline md:gap-gutter-lg"
          >
            <span class="shrink-0 font-mono md:w-80 text-mono-sm text-on-surface-variant">{{ item.token }} · {{ item.spec }}</span>
            <span :class="[item.classes, 'min-w-0 wrap-break-word text-on-surface']">Crea tu tienda en 30 minutos</span>
          </li>
        </ul>
      </AppCard>

      <!-- Forma, elevación, espaciado y movimiento -->
      <div class="grid gap-gutter-xl lg:grid-cols-2">
        <AppCard as="section" aria-labelledby="ds-radios">
          <h2 id="ds-radios" class="font-headline text-headline-md text-on-surface">Radios y elevación</h2>
          <ul class="flex flex-wrap gap-gutter-md">
            <li v-for="radius in radii" :key="radius.token" class="flex flex-col items-center gap-gutter-xs">
              <span :class="['size-16 border border-primary bg-accent', radius.classes]" aria-hidden="true" />
              <span class="font-mono text-mono-sm text-on-surface-variant">{{ radius.token }}</span>
            </li>
          </ul>
          <div class="flex flex-wrap gap-gutter-lg pt-gutter-sm">
            <div class="flex h-20 w-36 items-center justify-center rounded-lg bg-surface shadow-sm">
              <span class="font-mono text-mono-sm text-on-surface-variant">shadow-sm</span>
            </div>
            <div class="flex h-20 w-36 items-center justify-center rounded-lg bg-surface shadow-md">
              <span class="font-mono text-mono-sm text-on-surface-variant">shadow-md</span>
            </div>
          </div>
        </AppCard>

        <AppCard as="section" aria-labelledby="ds-espaciado">
          <h2 id="ds-espaciado" class="font-headline text-headline-md text-on-surface">Espaciado y movimiento</h2>
          <ul class="flex flex-col gap-gutter-sm">
            <li v-for="space in spacing" :key="space.token" class="flex items-center gap-gutter-md">
              <span :class="['h-4 shrink-0 rounded-sm bg-primary', space.classes]" aria-hidden="true" />
              <span class="font-mono text-mono-sm text-on-surface-variant">{{ space.token }} px</span>
            </li>
          </ul>
          <p class="font-body text-body-sm text-on-surface-variant">
            state-change: 150 ms ease-out · surface-enter: 250 ms cubic-bezier(0.2, 0, 0, 1). Con «reducir movimiento»
            activado en el sistema, las transiciones se desactivan.
          </p>
        </AppCard>
      </div>

      <!-- Botones -->
      <AppCard as="section" aria-labelledby="ds-botones">
        <h2 id="ds-botones" class="font-headline text-headline-md text-on-surface">Botones</h2>
        <p class="font-body text-body-sm text-on-surface-variant">
          El verde (primary) es solo para la acción principal de conversión, una por vista. Pasa el cursor o usa Tab para
          ver hover y foco.
        </p>
        <div class="flex flex-col gap-gutter-lg">
          <div class="flex flex-wrap items-center gap-gutter-md">
            <AppButton :icon="Store" @click="clicks += 1">Crear mi tienda gratis</AppButton>
            <AppButton variant="secondary">Ver cómo funciona</AppButton>
            <AppButton variant="ghost" :icon="Plus">Agregar producto</AppButton>
            <AppButton variant="danger">Cancelar pedido</AppButton>
          </div>
          <div class="flex flex-wrap items-center gap-gutter-md">
            <AppButton size="lg" :icon="ArrowRight" icon-position="right">Registrarme gratis</AppButton>
            <AppButton size="lg" variant="secondary">Tamaño grande</AppButton>
            <AppButton variant="secondary" to="/productos" :icon="Package">Enlace a productos</AppButton>
          </div>
          <div class="flex flex-wrap items-center gap-gutter-md">
            <AppButton :loading="loadingDemo" @click="simulateSave">Guardar cambios</AppButton>
            <AppButton loading>Cargando</AppButton>
            <AppButton disabled>Deshabilitado</AppButton>
            <AppButton variant="secondary" disabled>Deshabilitado</AppButton>
            <AppButton variant="danger" disabled>Deshabilitado</AppButton>
          </div>
          <div class="max-w-sm">
            <AppButton block :icon="ShoppingBag">Ancho completo</AppButton>
          </div>
          <p class="font-body text-body-sm text-on-surface-variant" aria-live="polite">
            Clics en «Crear mi tienda gratis»: <span class="font-mono">{{ clicks }}</span>
          </p>
        </div>
      </AppCard>

      <!-- Campos -->
      <AppCard as="section" aria-labelledby="ds-campos">
        <h2 id="ds-campos" class="font-headline text-headline-md text-on-surface">Campos de texto</h2>
        <div class="grid gap-gutter-lg md:grid-cols-2">
          <InputField
            v-model="businessName"
            label="Nombre de tu negocio"
            placeholder="Ej.: Panadería Doña Rosa"
            hint="Así te verán tus clientes."
            autocomplete="organization"
            required
          />
          <InputField
            v-model="phone"
            label="Teléfono"
            type="tel"
            prefix="+56"
            placeholder="9 1234 5678"
            autocomplete="tel-national"
            inputmode="tel"
          />
          <InputField
            v-model="email"
            label="Correo"
            type="email"
            error="Ingresa un correo válido, por ejemplo nombre@correo.cl."
            autocomplete="email"
            required
          />
          <InputField v-model="searchTerm" label="Buscar productos" type="search" :icon="Search" placeholder="Buscar" />
          <InputField model-value="Plan gratuito" label="Plan actual" disabled hint="Cámbialo desde Mi cuenta." />
          <SelectField v-model="category" label="¿Qué vendes?" :options="categoryOptions" placeholder="Selecciona un rubro" required />
          <SelectField model-value="" label="Rubro" :options="categoryOptions" placeholder="Selecciona un rubro" error="Selecciona un rubro." />
        </div>
      </AppCard>

      <!-- Badges y chips -->
      <div class="grid gap-gutter-xl lg:grid-cols-2">
        <AppCard as="section" aria-labelledby="ds-badges">
          <h2 id="ds-badges" class="font-headline text-headline-md text-on-surface">Badges</h2>
          <div class="flex flex-wrap items-center gap-gutter-sm">
            <AppBadge>Neutral</AppBadge>
            <AppBadge tone="info">Info</AppBadge>
            <AppBadge tone="success">+12 %</AppBadge>
            <AppBadge tone="warning" :icon="TriangleAlert">Atención</AppBadge>
            <AppBadge tone="danger">Error</AppBadge>
          </div>
          <div class="flex flex-wrap items-center gap-gutter-sm">
            <AppBadge size="sm" tone="danger">3</AppBadge>
            <AppBadge size="sm" tone="info">12</AppBadge>
            <AppBadge size="sm">99+</AppBadge>
          </div>
        </AppCard>

        <AppCard as="section" aria-labelledby="ds-chips">
          <h2 id="ds-chips" class="font-headline text-headline-md text-on-surface">Estados</h2>
          <div class="flex flex-col gap-gutter-sm">
            <span class="font-label text-label-md text-on-surface-variant">Pedido</span>
            <div class="flex flex-wrap gap-gutter-sm">
              <StatusChip v-for="status in orderStatuses" :key="status" kind="order" :status="status" />
            </div>
          </div>
          <div class="flex flex-col gap-gutter-sm">
            <span class="font-label text-label-md text-on-surface-variant">Stock</span>
            <div class="flex flex-wrap gap-gutter-sm">
              <StatusChip v-for="status in stockStatuses" :key="status" kind="stock" :status="status" />
            </div>
          </div>
        </AppCard>
      </div>

      <!-- KPIs -->
      <section aria-labelledby="ds-kpis" class="flex flex-col gap-gutter-md">
        <h2 id="ds-kpis" class="font-headline text-headline-md text-on-surface">Tarjetas KPI</h2>
        <div class="grid gap-gutter-md sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard label="Ventas de hoy" :value="formatCLP(184500)" :icon="Wallet" :trend="{ direction: 'up', percent: 12 }" hint="vs. ayer" />
          <KpiCard label="Pedidos nuevos" :value="8" :icon="ReceiptText" to="/pedidos" hint="Ver pedidos" />
          <KpiCard label="Stock bajo" :value="3" :icon="TriangleAlert" :trend="{ direction: 'down', percent: 4 }" />
          <KpiCard label="Productos publicados" :value="1240" :icon="Package" />
        </div>
      </section>

      <!-- Tarjetas -->
      <section aria-labelledby="ds-tarjetas" class="flex flex-col gap-gutter-md">
        <h2 id="ds-tarjetas" class="font-headline text-headline-md text-on-surface">Tarjetas</h2>
        <div class="grid gap-gutter-md md:grid-cols-3">
          <AppCard>
            <template #header>
              <h3 class="font-headline text-title-lg text-on-surface">Elevada</h3>
            </template>
            <p class="font-body text-body-md text-on-surface-variant">Fondo blanco con sombra suave y borde sutil.</p>
          </AppCard>
          <AppCard variant="outlined">
            <template #header>
              <h3 class="font-headline text-title-lg text-on-surface">Con borde</h3>
            </template>
            <p class="font-body text-body-md text-on-surface-variant">Sin sombra, para listas y paneles secundarios.</p>
          </AppCard>
          <AppCard variant="interactive" as="article">
            <template #header>
              <h3 class="font-headline text-title-lg text-on-surface">Interactiva</h3>
            </template>
            <p class="font-body text-body-md text-on-surface-variant">Eleva su sombra al pasar el cursor o al enfocar su acción.</p>
            <template #footer>
              <AppButton variant="secondary" :icon="ArrowRight" icon-position="right">Ver detalle</AppButton>
            </template>
          </AppCard>
        </div>
      </section>

      <!-- Estados de carga, vacío y error -->
      <section aria-labelledby="ds-estados" class="flex flex-col gap-gutter-md">
        <h2 id="ds-estados" class="font-headline text-headline-md text-on-surface">Cargando, vacío y error</h2>
        <div class="grid gap-gutter-md lg:grid-cols-3">
          <AppCard>
            <h3 class="font-headline text-title-lg text-on-surface">Cargando</h3>
            <div class="flex items-center gap-gutter-md">
              <SkeletonBlock shape="circle" label="Cargando foto" />
              <SkeletonBlock :lines="2" label="Cargando nombre" />
            </div>
            <SkeletonBlock shape="block" label="Cargando gráfico" />
          </AppCard>
          <AppCard padding="none">
            <EmptyState title="Aún no tienes pedidos" description="Comparte tu vitrina para recibir tu primer pedido.">
              <template #action>
                <AppButton variant="secondary" :icon="Store">Compartir mi vitrina</AppButton>
              </template>
            </EmptyState>
          </AppCard>
          <AppCard padding="none">
            <ErrorState :retrying="retrying" @retry="retry" />
            <p class="px-gutter-md pb-gutter-md text-center font-body text-body-sm text-on-surface-variant" aria-live="polite">
              Reintentos: <span class="font-mono">{{ retries }}</span>
            </p>
          </AppCard>
        </div>
      </section>

      <!-- Formato CLP -->
      <AppCard as="section" aria-labelledby="ds-clp">
        <h2 id="ds-clp" class="font-headline text-headline-md text-on-surface">Formato de precios (CLP)</h2>
        <ul class="flex flex-wrap gap-gutter-lg">
          <li v-for="price in prices" :key="price" class="flex flex-col">
            <span class="font-mono text-mono-sm text-on-surface-variant">formatCLP({{ price }})</span>
            <span class="font-headline text-title-lg text-on-surface">{{ formatCLP(price) }}</span>
          </li>
        </ul>
      </AppCard>

      <!-- Navegación inferior -->
      <AppCard as="section" aria-labelledby="ds-nav">
        <h2 id="ds-nav" class="font-headline text-headline-md text-on-surface">Navegación inferior</h2>
        <p class="font-body text-body-sm text-on-surface-variant">
          Visible solo bajo 768 px (móvil). El ítem de la página actual queda marcado con aria-current="page".
        </p>
        <p class="hidden font-body text-body-sm text-on-surface-variant md:block">
          Achica la ventana a menos de 768 px para verla.
        </p>
        <div class="overflow-hidden rounded-md border border-outline-variant md:hidden">
          <BottomNav :items="navItems" aria-label="Navegación de ejemplo" />
        </div>
      </AppCard>
    </main>
  </div>
</template>
