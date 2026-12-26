import { describe, expect, it } from 'vitest'
import { PATHS, resolveRoute } from './router'

const UUID = '3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70'

describe('resolveRoute', () => {
  it('RL-11: /inscripcion/<id> resuelve la ruta de inscripción, con o sin / final', () => {
    expect(resolveRoute(`/inscripcion/${UUID}`)).toEqual({ name: 'registration', registrationId: UUID })
    expect(resolveRoute(`/inscripcion/${UUID}/`)).toEqual({ name: 'registration', registrationId: UUID })
    expect(resolveRoute('/inscripcion/caf%C3%A9')).toEqual({ name: 'registration', registrationId: 'café' })
    expect(PATHS.registration(UUID)).toBe(`/inscripcion/${UUID}`)
  })

  it('RL-11: un segmento mal codificado no lanza y queda como id inválido', () => {
    expect(resolveRoute('/inscripcion/%E0%A4%A')).toEqual({ name: 'registration', registrationId: '' })
  })

  it('RL-12: /inscripcion sin id es desconocida y las demás rutas no cambian', () => {
    expect(resolveRoute('/inscripcion')).toEqual({ name: 'unknown' })
    expect(resolveRoute('/inscripcion/')).toEqual({ name: 'unknown' })
    expect(resolveRoute(`/inscripcion/${UUID}/extra`)).toEqual({ name: 'unknown' })
    expect(resolveRoute('/')).toEqual({ name: 'home' })
    expect(resolveRoute('/privacidad')).toEqual({ name: 'privacy' })
    expect(resolveRoute('/terminos/')).toEqual({ name: 'terms' })
    expect(resolveRoute('/otra')).toEqual({ name: 'unknown' })
  })

  it('AD-14: /admin resuelve la ruta de administración, con o sin / final', () => {
    expect(PATHS.admin).toBe('/admin')
    expect(resolveRoute('/admin')).toEqual({ name: 'admin' })
    expect(resolveRoute('/admin/')).toEqual({ name: 'admin' })
    expect(resolveRoute('/admin/x')).toEqual({ name: 'unknown' })
    expect(resolveRoute('/administracion')).toEqual({ name: 'unknown' })
  })
})
