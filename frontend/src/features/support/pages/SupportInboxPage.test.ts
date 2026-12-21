import { VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createQueryClient } from '@/app/query'
import { supportApi, type Inbox, type InboxTicket, type NpsSummary } from '../api/support.api'
import SupportInboxPage from './SupportInboxPage.vue'

vi.mock('../api/support.api', async (original) => ({
  ...(await original<typeof import('../api/support.api')>()),
  supportApi: { inbox: vi.fn(), npsSummary: vi.fn(), updateTicket: vi.fn() },
}))

const api = vi.mocked(supportApi)

const ticket = (overrides: Partial<InboxTicket> = {}): InboxTicket => ({
  id: 't-1',
  subject: '¿Cómo cambio mis colores?',
  category: { code: 'cuenta', label: 'Mi cuenta' },
  description: 'Quiero los colores de la panadería.',
  status: 'abierto',
  reply: null,
  repliedAt: null,
  createdAt: '2026-12-20T15:00:00Z',
  updatedAt: '2026-12-20T15:00:00Z',
  store: { name: 'Panadería Doña Rosa', slug: 'panaderia-dona-rosa' },
  contact: { name: 'María', email: 'maria@donarosa.example', whatsapp: null },
  ...overrides,
})

const SUMMARY: NpsSummary = {
  days: 90,
  responses: 4,
  promoters: 2,
  passives: 1,
  detractors: 1,
  score: 25,
  comments: [{ score: 10, comment: 'Me ordenó el negocio', store: 'Verdulería', createdAt: '2026-12-19T15:00:00Z' }],
}

async function mountAt(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/admin/soporte', name: 'admin-soporte', component: SupportInboxPage }],
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(SupportInboxPage, { global: { plugins: [router, [VueQueryPlugin, { queryClient: createQueryClient() }]] } })
  await flushPromises()
  return { wrapper, router }
}

afterEach(() => vi.clearAllMocks())

describe('Bandeja de soporte (spec 4D-1, criterio 2)', () => {
  it('muestra el NPS, los contadores y los tickets abiertos; el filtro va en la URL', async () => {
    const inbox: Inbox = { tickets: [ticket()], counts: { abierto: 1, en_curso: 2, resuelto: 3 } }
    api.inbox.mockResolvedValue(inbox)
    api.npsSummary.mockResolvedValue(SUMMARY)
    const { wrapper, router } = await mountAt('/admin/soporte')

    expect(api.inbox).toHaveBeenCalledWith('abierto')
    expect(wrapper.text()).toContain('+25')
    expect(wrapper.text()).toContain('4 respuestas')
    expect(wrapper.text()).toContain('“Me ordenó el negocio”')
    const filters = wrapper.findAll('nav button')
    expect(filters.map((button) => button.text())).toEqual(['Abiertos (1)', 'En curso (2)', 'Resueltos (3)', 'Todos (6)'])
    expect(filters[0]?.attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('[data-inbox-ticket]').text()).toContain('Panadería Doña Rosa')

    await filters[2]?.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ estado: 'resuelto' })
    expect(api.inbox).toHaveBeenLastCalledWith('resuelto')
  })

  it('un estado desconocido en la URL vuelve a abiertos; sin tickets muestra el vacío', async () => {
    api.inbox.mockResolvedValue({ tickets: [], counts: { abierto: 0, en_curso: 0, resuelto: 0 } })
    api.npsSummary.mockResolvedValue({ ...SUMMARY, responses: 0, promoters: 0, passives: 0, detractors: 0, score: null, comments: [] })
    const { wrapper } = await mountAt('/admin/soporte?estado=cerrado')
    expect(api.inbox).toHaveBeenCalledWith('abierto')
    expect(wrapper.text()).toContain('No hay tickets en este estado')
    expect(wrapper.text()).toContain('0 respuestas')
    expect(wrapper.text()).toContain('—')
  })

  it('abrir un ticket muestra el diálogo y al guardar avisa', async () => {
    api.inbox.mockResolvedValue({ tickets: [ticket()], counts: { abierto: 1, en_curso: 0, resuelto: 0 } })
    api.npsSummary.mockResolvedValue(SUMMARY)
    api.updateTicket.mockResolvedValue(ticket({ status: 'en_curso' }))
    const { wrapper } = await mountAt('/admin/soporte')
    await wrapper.get('[data-inbox-ticket] button').trigger('click')
    await flushPromises()
    await wrapper.get('select[name="ticketStatus"]').setValue('en_curso')
    await wrapper.get('form#ticket-form').trigger('submit')
    await flushPromises()
    expect(api.updateTicket).toHaveBeenCalledWith('t-1', { status: 'en_curso' })
    expect(wrapper.get('[role="status"]').text()).toBe('Guardamos el ticket "¿Cómo cambio mis colores?".')
  })

  it('si falla la carga ofrece reintentar', async () => {
    api.inbox.mockRejectedValue(new Error('red'))
    api.npsSummary.mockRejectedValue(new Error('red'))
    const { wrapper } = await mountAt('/admin/soporte')
    expect(wrapper.text()).toContain('No pudimos cargar los tickets')
    expect(wrapper.text()).toContain('No pudimos cargar el NPS')
  })
})
