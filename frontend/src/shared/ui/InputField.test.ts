import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import InputField from './InputField.vue'

describe('InputField', () => {
  it('asocia el label al input por id', () => {
    const wrapper = mount(InputField, { props: { label: 'Nombre de tu negocio' } })
    const input = wrapper.get('input')
    const label = wrapper.get('label')
    expect(input.attributes('id')).toBeTruthy()
    expect(label.attributes('for')).toBe(input.attributes('id'))
    expect(label.text()).toContain('Nombre de tu negocio')
  })

  it('emite update:modelValue al escribir (v-model)', async () => {
    const wrapper = mount(InputField, { props: { label: 'Nombre', modelValue: '' } })
    await wrapper.get('input').setValue('Panadería Doña Rosa')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['Panadería Doña Rosa'])
  })

  it('con error expone aria-invalid y lo enlaza con aria-describedby', () => {
    const wrapper = mount(InputField, { props: { label: 'Correo', error: 'Ingresa un correo válido.' } })
    const input = wrapper.get('input')
    expect(input.attributes('aria-invalid')).toBe('true')
    const errorId = input.attributes('aria-describedby')
    expect(errorId).toBeTruthy()
    expect(wrapper.get(`#${errorId}`).text()).toContain('Ingresa un correo válido.')
  })

  it('sin error no marca aria-invalid', () => {
    const wrapper = mount(InputField, { props: { label: 'Correo' } })
    expect(wrapper.get('input').attributes('aria-invalid')).toBeUndefined()
    expect(wrapper.get('input').attributes('aria-describedby')).toBeUndefined()
  })

  it('enlaza la ayuda y el error juntos en aria-describedby', () => {
    const wrapper = mount(InputField, { props: { label: 'Correo', hint: 'Te enviaremos los pedidos.', error: 'Falta el correo.' } })
    const ids = wrapper.get('input').attributes('aria-describedby')?.split(' ') ?? []
    expect(ids).toHaveLength(2)
    expect(wrapper.get(`#${ids[0]}`).text()).toBe('Te enviaremos los pedidos.')
  })

  it('marca required en el input y muestra el asterisco solo visual', () => {
    const wrapper = mount(InputField, { props: { label: 'Nombre', required: true } })
    expect(wrapper.get('input').attributes()).toHaveProperty('required')
    expect(wrapper.get('label span[aria-hidden="true"]').text()).toBe('*')
  })

  it('muestra el prefijo y pasa atributos extra al input', () => {
    const wrapper = mount(InputField, {
      props: { label: 'Teléfono', type: 'tel', prefix: '+56' },
      attrs: { placeholder: '9 1234 5678', autocomplete: 'tel-national', class: 'mi-clase' },
    })
    expect(wrapper.text()).toContain('+56')
    const input = wrapper.get('input')
    expect(input.attributes('type')).toBe('tel')
    expect(input.attributes('placeholder')).toBe('9 1234 5678')
    expect(input.attributes('autocomplete')).toBe('tel-national')
    expect(input.classes()).not.toContain('mi-clase')
    expect(wrapper.classes()).toContain('mi-clase')
  })

  it('respeta un id explícito', () => {
    const wrapper = mount(InputField, { props: { label: 'RUT', id: 'rut' } })
    expect(wrapper.get('input').attributes('id')).toBe('rut')
  })

  it('deshabilitado no permite editar', () => {
    const wrapper = mount(InputField, { props: { label: 'Plan', disabled: true } })
    expect(wrapper.get('input').attributes()).toHaveProperty('disabled')
  })
})
