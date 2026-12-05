import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'

function openAt(path: string) {
  window.history.pushState({}, '', path)
  return render(<App />)
}

afterEach(() => {
  window.history.pushState({}, '', '/')
})

describe('App: rutas públicas', () => {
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
