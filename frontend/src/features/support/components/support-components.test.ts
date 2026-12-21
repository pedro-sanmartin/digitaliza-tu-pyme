import { VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount, type DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Plugin } from 'vue'
import { ApiError } from '@/app/http'
import { createQueryClient } from '@/app/query'
import { supportApi, type InboxTicket, type Ticket } from '../api/support.api'
import { NPS_SNOOZE_KEY } from '../lib/support'
import NpsCard from './NpsCard.vue'
import SupportCard from './SupportCard.vue'
import TicketDialog from './TicketDialog.vue'

vi.mock('../api/support.api', async (original) => ({
  ...(await original<typeof import('../api/support.api')>()),
  supportApi: { myTickets: vi.fn(), createTicket: vi.fn(), npsStatus: vi.fn(), answerNps: vi.fn(), updateTicket: vi.fn() },
}))

const api = vi.mocked(supportApi)
const problem = (status: number, detail: string) =>
  ApiError.fromResponse(new Response(JSON.stringify({ status, detail }), { status, headers: { 'content-type': 'application/problem+json' } }))
function buttonByText(wrapper: VueWrapper, text: string): DOMWrapper<HTMLButtonElement> {
  const button = wrapper.findAll('button').find((candidate) => candidate.text() === text)
  if (!button) throw new Error(`Sin botón "${text}"`)
  return button
}
const plugins = (): (Plugin | [Plugin, ...unknown[]])[] => [[VueQueryPlugin, { queryClient: createQueryClient() }]]

const ticket = (overrides: Partial<Ticket> = {}): Ticket => ({
  id: 't-1',
  subject: 'No puedo subir fotos',
  category: { code: 'catalogo', label: 'Productos e inventario' },
  description: 'Aparece un error al subir la foto.',
  status: 'abierto',
  reply: null,
  repliedAt: null,
  createdAt: '2026-12-20T15:00:00Z',
  ...overrides,
})

beforeEach(() => localStorage.clear())
afterEach(() => vi.clearAllMocks())

describe('SupportCard (criterio 2)', () => {
  it('muestra los tickets con su estado y la respuesta del equipo, como texto', async () => {
    api.myTickets.mockResolvedValue([
      ticket({ status: 'resuelto', reply: 'Usa una foto <b>JPG</b>.', repliedAt: '2026-12-21T12:00:00Z' }),
    ])
    const wrapper = mount(SupportCard, { global: { plugins: plugins() } })
    await flushPromises()
    expect(wrapper.get('[data-ticket-status]').text()).toBe('Resuelto')
    expect(wrapper.get('[data-ticket-reply]').text()).toContain('Usa una foto <b>JPG</b>.')
    expect(wrapper.find('[data-ticket-reply] b').exists()).toBe(false)
  })

  it('valida en el cliente y envía el ticket; queda arriba en la lista', async () => {
    api.myTickets.mockResolvedValue([])
    api.createTicket.mockResolvedValue(ticket({ id: 't-2', subject: 'Cambiar mi plan' }))
    const wrapper = mount(SupportCard, { global: { plugins: plugins() }, attachTo: document.body })
    await flushPromises()
    expect(wrapper.text()).toContain('Aún no nos has escrito')

    await buttonByText(wrapper, 'Pedir ayuda').trigger('click')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.createTicket).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Escribe un asunto de al menos 4 caracteres.')

    await wrapper.get('input[name="subject"]').setValue('Cambiar mi plan')
    await wrapper.get('select[name="ticketCategory"]').setValue('pagos')
    await wrapper.get('textarea[name="description"]').setValue('Quiero pasar al Plan Emprendedor.')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.createTicket).toHaveBeenCalledWith({ subject: 'Cambiar mi plan', category: 'pagos', description: 'Quiero pasar al Plan Emprendedor.' })
    expect(wrapper.get('[role="status"]').text()).toContain('Recibimos tu mensaje')
    expect(wrapper.findAll('[data-ticket]')).toHaveLength(1)
    wrapper.unmount()
  })

  it('el límite de 5 abiertos (409) se muestra como aviso', async () => {
    api.myTickets.mockResolvedValue([])
    api.createTicket.mockRejectedValue(await problem(409, 'Ya tienes 5 solicitudes abiertas.'))
    const wrapper = mount(SupportCard, { global: { plugins: plugins() } })
    await flushPromises()
    await buttonByText(wrapper, 'Pedir ayuda').trigger('click')
    await wrapper.get('input[name="subject"]').setValue('Otra consulta')
    await wrapper.get('select[name="ticketCategory"]').setValue('otro')
    await wrapper.get('textarea[name="description"]').setValue('Necesito ayuda con otra cosa.')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Ya tienes 5 solicitudes abiertas.')
  })
})

describe('NpsCard (criterio 3)', () => {
  it('no aparece si la API dice que no corresponde', async () => {
    api.npsStatus.mockResolvedValue(false)
    const wrapper = mount(NpsCard, { global: { plugins: plugins() } })
    await flushPromises()
    expect(wrapper.find('[data-nps]').exists()).toBe(false)
  })

  it('"Ahora no" la oculta y la guarda 30 días; con el aviso guardado ni consulta la API', async () => {
    api.npsStatus.mockResolvedValue(true)
    const wrapper = mount(NpsCard, { global: { plugins: plugins() } })
    await flushPromises()
    expect(wrapper.find('[data-nps]').exists()).toBe(true)
    await buttonByText(wrapper, 'Ahora no').trigger('click')
    expect(wrapper.find('[data-nps]').exists()).toBe(false)
    expect(localStorage.getItem(NPS_SNOOZE_KEY)).not.toBeNull()

    api.npsStatus.mockClear()
    const again = mount(NpsCard, { global: { plugins: plugins() } })
    await flushPromises()
    expect(again.find('[data-nps]').exists()).toBe(false)
    expect(api.npsStatus).not.toHaveBeenCalled()
  })

  it('pide un puntaje, envía el comentario y agradece', async () => {
    api.npsStatus.mockResolvedValue(true)
    api.answerNps.mockResolvedValue({ saved: true })
    const wrapper = mount(NpsCard, { global: { plugins: plugins() } })
    await flushPromises()
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('[role="alert"]').text()).toBe('Elige un número del 0 al 10.')
    expect(wrapper.findAll('input[type="radio"]')).toHaveLength(11)

    await wrapper.get('input[type="radio"][value="9"]').setValue(true)
    await wrapper.get('textarea').setValue('  Me ordenó el negocio  ')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.answerNps).toHaveBeenCalledWith({ score: 9, comment: 'Me ordenó el negocio' })
    expect(wrapper.text()).toContain('¡Gracias!')
  })
})

describe('TicketDialog (criterio 2)', () => {
  const inboxTicket: InboxTicket = {
    ...ticket(),
    store: { name: 'Panadería Doña Rosa', slug: 'panaderia-dona-rosa' },
    contact: { name: 'María', email: 'maria@donarosa.example', whatsapp: '+56912345678' },
    updatedAt: '2026-12-20T15:00:00Z',
  }

  it('resolver sin respuesta no llama a la API; con respuesta guarda y avisa', async () => {
    api.updateTicket.mockResolvedValue({ ...inboxTicket, status: 'resuelto', reply: 'Listo.' })
    const wrapper = mount(TicketDialog, { props: { ticket: inboxTicket, open: false }, global: { plugins: plugins() } })
    await wrapper.setProps({ open: true })
    expect(wrapper.text()).toContain('Panadería Doña Rosa')
    expect(wrapper.text()).toContain('maria@donarosa.example')

    await wrapper.get('select[name="ticketStatus"]').setValue('resuelto')
    await wrapper.get('form').trigger('submit')
    expect(api.updateTicket).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Para resolver el ticket, escribe una respuesta.')

    await wrapper.get('textarea[name="reply"]').setValue('Listo.')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.updateTicket).toHaveBeenCalledWith('t-1', { status: 'resuelto', reply: 'Listo.' })
    expect(wrapper.emitted('saved')?.[0]).toEqual(['Guardamos el ticket "No puedo subir fotos".'])
  })
})
