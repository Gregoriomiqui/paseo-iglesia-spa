import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resendReceipt } from '../infra/adminActions'
import { checkIsAdmin, getSessionEmail, onAuthChange, signOut } from '../infra/adminAuth'
import { AdminPage } from './AdminPage'

vi.mock('../infra/adminAuth', () => ({
  signIn: vi.fn(),
  signOut: vi.fn(),
  getSessionEmail: vi.fn(),
  checkIsAdmin: vi.fn(),
  onAuthChange: vi.fn(),
}))
vi.mock('../infra/adminActions', () => ({ approveVoucher: vi.fn(), resendReceipt: vi.fn(), registerExempt: vi.fn() }))
vi.mock('../infra/transportAvailability', () => ({ fetchSeatsTaken: vi.fn().mockResolvedValue(null) }))

const EMAIL = 'admin@iglesia.cl'

beforeEach(() => {
  vi.mocked(onAuthChange).mockReturnValue(() => {})
  vi.mocked(signOut).mockResolvedValue()
  vi.mocked(getSessionEmail).mockResolvedValue(EMAIL)
  vi.mocked(checkIsAdmin).mockResolvedValue(true)
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('AdminPage', () => {
  it('AD-21: loading → spinner con "Cargando…"', () => {
    vi.mocked(getSessionEmail).mockReturnValue(new Promise(() => {}))
    render(<AdminPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Administración' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Cargando…')
  })

  it('AD-21: sin sesión → login', async () => {
    vi.mocked(getSessionEmail).mockResolvedValue(null)
    render(<AdminPage />)

    expect(await screen.findByRole('button', { name: 'Ingresar' })).toBeInTheDocument()
  })

  it('AD-21: not_admin → mensaje con el email y "Cerrar sesión"', async () => {
    vi.mocked(checkIsAdmin).mockResolvedValue(false)
    render(<AdminPage />)

    expect(
      await screen.findByText(`Esta cuenta (${EMAIL}) no tiene permisos de administración.`),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(signOut).toHaveBeenCalled()
    expect(await screen.findByRole('button', { name: 'Ingresar' })).toBeInTheDocument()
  })

  it('AD-21: error → alerta y "Reintentar" vuelve a consultar', async () => {
    vi.mocked(checkIsAdmin).mockResolvedValueOnce('error')
    render(<AdminPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos verificar tu sesión.')
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByText(`Sesión iniciada como ${EMAIL}`)).toBeInTheDocument()
    expect(checkIsAdmin).toHaveBeenCalledTimes(2)
  })

  it('AD-21: admin → menú', async () => {
    render(<AdminPage />)

    expect(await screen.findByText(`Sesión iniciada como ${EMAIL}`)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Gestión' }))
    expect(screen.getByRole('region', { name: 'Validar voucher manualmente' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Reenviar comprobante' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Inscribir persona eximida de pago' })).toBeInTheDocument()
  })

  it('AD-30: una acción unauthorized cierra la sesión y el login avisa que expiró', async () => {
    vi.mocked(resendReceipt).mockResolvedValue({ kind: 'unauthorized' })
    const user = userEvent.setup()
    render(<AdminPage />)
    await user.click(await screen.findByRole('tab', { name: 'Gestión' }))
    const resendCard = await screen.findByRole('region', { name: 'Reenviar comprobante' })
    await user.type(within(resendCard).getByLabelText('RUT'), '12.345.678-5')

    await user.click(within(resendCard).getByRole('button', { name: 'Reenviar comprobante' }))

    expect(signOut).toHaveBeenCalled()
    expect(await screen.findByText('Tu sesión expiró. Ingresa de nuevo.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ingresar' })).toBeInTheDocument()
  })

  it('AD-31: "Cerrar sesión" en el menú vuelve al login sin aviso de expiración', async () => {
    render(<AdminPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }))

    expect(signOut).toHaveBeenCalled()
    expect(await screen.findByRole('button', { name: 'Ingresar' })).toBeInTheDocument()
    expect(screen.queryByText('Tu sesión expiró. Ingresa de nuevo.')).not.toBeInTheDocument()
  })
})
