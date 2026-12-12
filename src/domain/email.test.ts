import { describe, expect, it } from 'vitest'
import { validateEmail } from './email'

describe('validateEmail', () => {
  it('V-05: correo válido', () => {
    expect(validateEmail('usuario@gmail.com')).toBe(true)
    expect(validateEmail('nombre.apellido+tag@sub.dominio.cl')).toBe(true)
  })

  it.each(['usuario@gmail', 'usuario@.com', 'usuario', '@gmail.com', 'us er@gmail.com', 'usuario@@gmail.com', ''])(
    'V-06: rechaza correo mal formado %j',
    (email) => {
      expect(validateEmail(email)).toBe(false)
    },
  )

  it('V-28: exige al menos 2 letras en el dominio superior', () => {
    expect(validateEmail('a@b.c')).toBe(false)
    expect(validateEmail('a@b.c1')).toBe(false)
    expect(validateEmail('a@b.cl')).toBe(true)
    expect(validateEmail('a@dominio.museum')).toBe(true)
  })

  it('V-29: rechaza etiquetas de dominio que empiezan o terminan en guion', () => {
    expect(validateEmail('a@-gmail.com')).toBe(false)
    expect(validateEmail('a@gmail-.com')).toBe(false)
    expect(validateEmail('a@mi-iglesia.cl')).toBe(true)
  })
})
