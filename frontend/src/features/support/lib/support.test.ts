import { describe, expect, it } from 'vitest'
import {
  formatNps,
  formatTicketDate,
  responsesLabel,
  inboxFilterOf,
  NPS_SNOOZE_KEY,
  npsSnoozed,
  snoozeNps,
  validateReply,
  validateTicket,
} from './support'

const NOW = new Date('2026-12-21T15:00:00Z')

function memoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, value),
  }
}

describe('validateTicket', () => {
  it('exige asunto, tema y un mensaje de al menos 10 caracteres', () => {
    expect(validateTicket({ subject: ' Hi ', category: 'nada', description: 'corto' })).toEqual({
      subject: 'Escribe un asunto de al menos 4 caracteres.',
      category: 'Elige un tema.',
      description: 'Cuéntanos qué pasa con al menos 10 caracteres.',
    })
    expect(validateTicket({ subject: 'No puedo subir fotos', category: 'catalogo', description: 'Aparece un error al subir.' })).toEqual({})
  })
})

describe('validateReply', () => {
  it('resolver exige respuesta; los otros estados no', () => {
    expect(validateReply('resuelto', '  ')).toEqual({ reply: 'Para resolver el ticket, escribe una respuesta.' })
    expect(validateReply('en_curso', '')).toEqual({})
    expect(validateReply('resuelto', 'Listo, ya quedó.')).toEqual({})
    expect(validateReply('abierto', 'x'.repeat(2001)).reply).toContain('demasiado larga')
  })
})

describe('inboxFilterOf', () => {
  it('acepta los estados y "todos"; cualquier otro valor vuelve a abierto', () => {
    expect(inboxFilterOf('resuelto')).toBe('resuelto')
    expect(inboxFilterOf('todos')).toBe('todos')
    expect(inboxFilterOf('cerrado')).toBe('abierto')
    expect(inboxFilterOf(undefined)).toBe('abierto')
  })
})

describe('"Ahora no" de la encuesta NPS', () => {
  it('la oculta 30 días en este navegador', () => {
    const storage = memoryStorage()
    expect(npsSnoozed(storage, NOW)).toBe(false)
    snoozeNps(storage, NOW)
    expect(storage.getItem(NPS_SNOOZE_KEY)).toBe('2027-01-20T15:00:00.000Z')
    expect(npsSnoozed(storage, new Date('2027-01-20T14:59:00Z'))).toBe(true)
    expect(npsSnoozed(storage, new Date('2027-01-20T15:00:00Z'))).toBe(false)
  })

  it('sin almacenamiento o con un valor dañado, la encuesta se muestra', () => {
    expect(npsSnoozed(null, NOW)).toBe(false)
    const storage = memoryStorage()
    storage.setItem(NPS_SNOOZE_KEY, 'mañana')
    expect(npsSnoozed(storage, NOW)).toBe(false)
  })
})

describe('formatos', () => {
  it('NPS con signo y fecha en hora de Chile', () => {
    expect(formatNps(35)).toBe('+35')
    expect(formatNps(0)).toBe('0')
    expect(formatNps(-20)).toBe('-20')
    expect(formatNps(null)).toBe('—')
    expect(responsesLabel(1)).toBe('1 respuesta')
    expect(responsesLabel(0)).toBe('0 respuestas')
    expect(formatTicketDate('2026-12-20T15:00:00Z')).toMatch(/^20 dic 2026,? 12:00$/)
  })
})
