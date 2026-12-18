import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import SelectField from './SelectField.vue'

const options = [
  { value: 'panaderia', label: 'Panadería y pastelería' },
  { value: 'otro', label: 'Otro rubro' },
]

describe('SelectField', () => {
  it('asocia el label, muestra el placeholder deshabilitado y las opciones', () => {
    const wrapper = mount(SelectField, { props: { label: '¿Qué vendes?', options, placeholder: 'Selecciona un rubro' } })
    const select = wrapper.get('select')
    expect(wrapper.get('label').attributes('for')).toBe(select.attributes('id'))
    const rendered = wrapper.findAll('option')
    expect(rendered.map((option) => option.text())).toEqual(['Selecciona un rubro', 'Panadería y pastelería', 'Otro rubro'])
    expect(rendered[0]?.attributes('disabled')).toBeDefined()
  })

  it('funciona con v-model', async () => {
    const wrapper = mount(SelectField, { props: { label: 'Rubro', options, modelValue: '' } })
    await wrapper.get('select').setValue('otro')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['otro'])
  })

  it('con error expone aria-invalid y lo describe junto a la ayuda', () => {
    const wrapper = mount(SelectField, {
      props: { label: 'Rubro', options, hint: 'Elige el más parecido.', error: 'Selecciona un rubro.', id: 'rubro' },
    })
    const select = wrapper.get('select')
    expect(select.attributes('aria-invalid')).toBe('true')
    expect(select.attributes('aria-describedby')).toBe('rubro-hint rubro-error')
    expect(wrapper.get('#rubro-error').text()).toContain('Selecciona un rubro.')
  })
})
