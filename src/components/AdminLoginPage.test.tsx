import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { signIn } from '../infra/adminAuth'
import { AdminLoginPage } from './AdminLoginPage'

vi.mock('../infra/adminAuth', () => ({ signIn: vi.fn() }))

afterEach(() => {
  vi.clearAllMocks()
})

async function fillAndSubmit(email: string, password: string) {
  const user = userEvent.setup()
  if (email) await user.type(screen.getByLabelText('Email'), email)
  if (password) await user.type(screen.getByLabelText('Contraseña'), password)
  await user.click(screen.getByRole('button', { name: 'Ingresar' }))
  return user
}

describe('AdminLoginPage', () => {
  it('AD-17: al montar, el foco está en Email y los campos tienen el autocompletado correcto', () => {
    render(<AdminLoginPage expired={false} />)

    const email = screen.getByLabelText('Email')
    expect(email).toHaveFocus()
    expect(email).toHaveAttribute('type', 'email')
    expect(email).toHaveAttribute('autocomplete', 'username')
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'password')
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('autocomplete', 'current-password')
    expect(screen.queryByText('Tu sesión expiró. Ingresa de nuevo.')).not.toBeInTheDocument()
  })

  it('AD-18: con campos vacíos muestra los errores y no llama a signIn', async () => {
    render(<AdminLoginPage expired={false} />)

    await fillAndSubmit('', '')

    expect(screen.getByText('Ingresa tu email')).toBeInTheDocument()
    expect(screen.getByText('Ingresa tu contraseña')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
    expect(signIn).not.toHaveBeenCalled()
  })

  it('AD-18: un email con solo espacios cuenta como vacío', async () => {
    render(<AdminLoginPage expired={false} />)

    await fillAndSubmit('   ', 'clave')

    expect(screen.getByText('Ingresa tu email')).toBeInTheDocument()
    expect(screen.queryByText('Ingresa tu contraseña')).not.toBeInTheDocument()
    expect(signIn).not.toHaveBeenCalled()
  })

  it.each([
    ['invalid_credentials', 'Email o contraseña incorrectos.'],
    ['error', 'No pudimos conectar. Intenta de nuevo.'],
  ] as const)('AD-19: %s → alerta, contraseña vacía y enfocada', async (kind, message) => {
    vi.mocked(signIn).mockResolvedValue({ kind })
    render(<AdminLoginPage expired={false} />)

    await fillAndSubmit('admin@iglesia.cl', 'mala')

    expect(signIn).toHaveBeenCalledWith('admin@iglesia.cl', 'mala')
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByLabelText('Contraseña')).toHaveValue('')
    expect(screen.getByLabelText('Contraseña')).toHaveFocus()
    expect(screen.getByLabelText('Email')).toHaveValue('admin@iglesia.cl')
    expect(screen.getByRole('button', { name: 'Ingresar' })).toBeEnabled()
  })

  it('AD-20: doble clic llama a signIn una sola vez y el botón queda en "Ingresando…"', async () => {
    vi.mocked(signIn).mockReturnValue(new Promise(() => {}))
    render(<AdminLoginPage expired={false} />)
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Email'), 'admin@iglesia.cl')
    await user.type(screen.getByLabelText('Contraseña'), 'clave')

    await user.dblClick(screen.getByRole('button', { name: 'Ingresar' }))

    expect(signIn).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Ingresando…' })).toBeDisabled()
  })

  it('AD-30: con expired muestra el aviso de sesión expirada', () => {
    render(<AdminLoginPage expired />)

    expect(screen.getByText('Tu sesión expiró. Ingresa de nuevo.')).toBeInTheDocument()
  })
})
