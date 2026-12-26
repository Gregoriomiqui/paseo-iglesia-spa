import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

const { fetchRegistration } = vi.hoisted(() => ({ fetchRegistration: vi.fn() }))
vi.mock('./infra/registrationLookup', () => ({ fetchRegistration }))
vi.mock('./infra/adminAuth', () => ({
  signIn: vi.fn(),
  signOut: vi.fn(),
  getSessionEmail: vi.fn().mockResolvedValue(null),
  checkIsAdmin: vi.fn(),
  onAuthChange: vi.fn(() => () => {}),
}))

function openAt(path: string) {
  window.history.pushState({}, '', path)
  return render(<App />)
}

afterEach(() => {
  window.history.pushState({}, '', '/')
})

describe('App: rutas públicas', () => {
  it('RL-19: /inscripcion/<id> muestra la consulta, sin formulario, con el pie legal', async () => {
    fetchRegistration.mockResolvedValue({ kind: 'not_found' })
    openAt('/inscripcion/3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70')

    expect(screen.getByRole('heading', { level: 1, name: 'Tu inscripción al paseo' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Nombre')).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Información legal' })).toBeInTheDocument()
    expect(await screen.findByText(/No encontramos esta inscripción/)).toBeInTheDocument()
    expect(fetchRegistration).toHaveBeenCalledWith('3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70')
    expect(window.location.pathname).toBe('/inscripcion/3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70')
  })

  it('AD-40: /admin muestra la administración con el login y el pie legal en la misma pestaña', async () => {
    openAt('/admin')

    expect(screen.getByRole('heading', { level: 1, name: 'Administración' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Ingresar' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Nombre')).not.toBeInTheDocument()
    const footer = screen.getByRole('navigation', { name: 'Información legal' })
    expect(footer).toBeInTheDocument()
    for (const link of footer.querySelectorAll('a')) expect(link).not.toHaveAttribute('target', '_blank')
    expect(window.location.pathname).toBe('/admin')
  })

  it('PV-21: /privacidad muestra la política completa, sin formulario', () => {
    openAt('/privacidad')

    expect(screen.getByRole('heading', { level: 1, name: 'Política de Privacidad' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /7\. Tus derechos/ })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Nombre')).not.toBeInTheDocument()
    expect(document.title).toContain('Política de Privacidad')
  })

  it('PV-22: /terminos muestra los términos completos', () => {
    openAt('/terminos')

    expect(screen.getByRole('heading', { level: 1, name: 'Términos y Condiciones' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Nombre')).not.toBeInTheDocument()
    expect(document.title).toContain('Términos y Condiciones')
  })

  it('PV-23: una ruta desconocida vuelve a / y muestra el formulario', () => {
    openAt('/no-existe')

    expect(window.location.pathname).toBe('/')
    expect(screen.getByLabelText('Nombre')).toBeInTheDocument()
  })

  it('PV-25: Volver al registro navega a / sin recargar', async () => {
    const user = userEvent.setup()
    openAt('/privacidad')

    await user.click(screen.getByRole('link', { name: 'Volver al registro' }))

    expect(window.location.pathname).toBe('/')
    expect(screen.getByLabelText('Nombre')).toBeInTheDocument()
  })

  it('PV-08: el formulario muestra el pie con ambos enlaces', () => {
    openAt('/')

    expect(screen.getByRole('link', { name: 'Política de Privacidad' })).toHaveAttribute('href', '/privacidad')
    expect(screen.getByRole('link', { name: 'Términos y Condiciones' })).toHaveAttribute('href', '/terminos')
  })
})
