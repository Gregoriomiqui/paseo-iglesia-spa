import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { approveVoucher, resendReceipt } from '../infra/adminActions'
import { fetchRegistration } from '../infra/registrationLookup'
import { AdminMenu } from './AdminMenu'

vi.mock('../infra/adminActions', () => ({ approveVoucher: vi.fn(), resendReceipt: vi.fn(), registerExempt: vi.fn() }))
vi.mock('../infra/transportAvailability', () => ({ fetchSeatsTaken: vi.fn().mockResolvedValue(null) }))
vi.mock('../infra/registrationLookup', () => ({ fetchRegistration: vi.fn() }))

const ID = '3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70'
const EMAIL = 'admin@iglesia.cl'
const onSignOut = vi.fn()

afterEach(() => {
  vi.clearAllMocks()
})

function renderMenu() {
  render(<AdminMenu email={EMAIL} onSignOut={onSignOut} />)
  fireEvent.click(screen.getByRole('tab', { name: 'Gestión' }))
  return {
    user: userEvent.setup(),
    approveCard: screen.getByRole('region', { name: 'Validar voucher manualmente' }),
    resendCard: screen.getByRole('region', { name: 'Reenviar comprobante' }),
  }
}

async function approve(user: ReturnType<typeof userEvent.setup>, card: HTMLElement, id = ID) {
  await user.type(within(card).getByLabelText('ID de registro'), id)
  await user.click(within(card).getByRole('button', { name: 'Aprobar pago' }))
}

describe('AdminMenu', () => {
  it('AD-31: muestra el email de la sesión y "Cerrar sesión" llama a onSignOut', async () => {
    const { user } = renderMenu()

    expect(screen.getByText(`Sesión iniciada como ${EMAIL}`)).toBeInTheDocument()
    expect(screen.getByLabelText('ID de registro')).not.toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }))

    expect(onSignOut).toHaveBeenCalledWith()
  })
})

describe('AdminMenu · Validar voucher', () => {
  it('AD-22: un ID con formato inválido muestra el error de campo y no envía nada', async () => {
    const { user, approveCard } = renderMenu()

    await approve(user, approveCard, 'no-es-un-uuid')

    expect(within(approveCard).getByText('El ID de registro no es válido')).toBeInTheDocument()
    expect(within(approveCard).getByLabelText('ID de registro')).toHaveAttribute('aria-invalid', 'true')
    expect(approveVoucher).not.toHaveBeenCalled()
  })

  it('AD-23: con un ID válido aprueba directamente, sin consultar Supabase', async () => {
    vi.mocked(approveVoucher).mockResolvedValue({ kind: 'ok' })
    const { user, approveCard } = renderMenu()

    await approve(user, approveCard, `  ${ID}  `)

    expect(approveVoucher).toHaveBeenCalledWith(ID)
    expect(fetchRegistration).not.toHaveBeenCalled()
    expect(within(approveCard).queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument()
  })

  it('AD-26: ok confirma y deja el campo vacío', async () => {
    vi.mocked(approveVoucher).mockResolvedValue({ kind: 'ok' })
    const { user, approveCard } = renderMenu()

    await approve(user, approveCard)

    expect(await within(approveCard).findByRole('status')).toHaveTextContent(
      'Pago aprobado. Make enviará el comprobante al grupo.',
    )
    expect(within(approveCard).getByLabelText('ID de registro')).toHaveValue('')
  })

  it.each([
    ['not_found', 'Make no encontró esta inscripción.'],
    ['error', 'No pudimos aprobar el pago. Intenta de nuevo.'],
  ] as const)('AD-26: %s muestra la alerta, conserva el ID y permite reintentar', async (kind, message) => {
    vi.mocked(approveVoucher).mockResolvedValue({ kind })
    const { user, approveCard } = renderMenu()

    await approve(user, approveCard)

    expect(await within(approveCard).findByRole('alert')).toHaveTextContent(message)
    expect(within(approveCard).getByLabelText('ID de registro')).toHaveValue(ID)
    expect(within(approveCard).getByRole('button', { name: 'Aprobar pago' })).toBeEnabled()
  })

  it('AD-26: doble clic en "Aprobar pago" llama a Make una sola vez', async () => {
    vi.mocked(approveVoucher).mockReturnValue(new Promise(() => {}))
    const { user, approveCard } = renderMenu()
    await user.type(within(approveCard).getByLabelText('ID de registro'), ID)

    await user.dblClick(within(approveCard).getByRole('button', { name: 'Aprobar pago' }))

    expect(approveVoucher).toHaveBeenCalledTimes(1)
    expect(within(approveCard).getByRole('button', { name: 'Aprobando…' })).toBeDisabled()
  })
})

describe('AdminMenu · Reenviar comprobante', () => {
  async function submitRut(user: ReturnType<typeof userEvent.setup>, card: HTMLElement, rut: string) {
    await user.type(within(card).getByLabelText('RUT'), rut)
    await user.click(within(card).getByRole('button', { name: 'Reenviar comprobante' }))
  }

  it('AD-28: un RUT inválido muestra el error y no envía nada', async () => {
    const { user, resendCard } = renderMenu()

    await submitRut(user, resendCard, '12.345.678-9')

    expect(within(resendCard).getByText('El RUT no es válido')).toBeInTheDocument()
    expect(resendReceipt).not.toHaveBeenCalled()
  })

  it('AD-29: RUT válido → ok confirma y vacía el campo', async () => {
    vi.mocked(resendReceipt).mockResolvedValue({ kind: 'ok' })
    const { user, resendCard } = renderMenu()

    await submitRut(user, resendCard, '12.345.678-5')

    expect(resendReceipt).toHaveBeenCalledWith('12.345.678-5')
    expect(await within(resendCard).findByRole('status')).toHaveTextContent('Comprobante reenviado.')
    expect(within(resendCard).getByLabelText('RUT')).toHaveValue('')
  })

  it.each([
    ['not_found', 'No encontramos una inscripción con ese RUT.'],
    ['error', 'No pudimos reenviar el comprobante. Intenta de nuevo.'],
  ] as const)('AD-29: %s muestra la alerta y conserva el RUT', async (kind, message) => {
    vi.mocked(resendReceipt).mockResolvedValue({ kind })
    const { user, resendCard } = renderMenu()

    await submitRut(user, resendCard, '12.345.678-5')

    expect(await within(resendCard).findByRole('alert')).toHaveTextContent(message)
    expect(within(resendCard).getByLabelText('RUT')).toHaveValue('12.345.678-5')
  })

  it('AD-29: doble clic envía una sola vez', async () => {
    vi.mocked(resendReceipt).mockReturnValue(new Promise(() => {}))
    const { user, resendCard } = renderMenu()
    await user.type(within(resendCard).getByLabelText('RUT'), '12.345.678-5')

    await user.dblClick(within(resendCard).getByRole('button', { name: 'Reenviar comprobante' }))

    expect(resendReceipt).toHaveBeenCalledTimes(1)
    expect(within(resendCard).getByRole('button', { name: 'Reenviando…' })).toBeDisabled()
  })
})

describe('AdminMenu · sesión expirada', () => {
  it('AD-30: unauthorized al aprobar cierra la sesión como expirada', async () => {
    vi.mocked(approveVoucher).mockResolvedValue({ kind: 'unauthorized' })
    const { user, approveCard } = renderMenu()

    await approve(user, approveCard)

    expect(onSignOut).toHaveBeenCalledWith({ expired: true })
  })

  it('AD-30: unauthorized al reenviar cierra la sesión como expirada', async () => {
    vi.mocked(resendReceipt).mockResolvedValue({ kind: 'unauthorized' })
    const { user, resendCard } = renderMenu()
    await user.type(within(resendCard).getByLabelText('RUT'), '12.345.678-5')

    await user.click(within(resendCard).getByRole('button', { name: 'Reenviar comprobante' }))

    expect(onSignOut).toHaveBeenCalledWith({ expired: true })
  })
})

describe('AdminMenu · tabs', () => {
  it('BU-10: Check-in por defecto; clic y flechas cambian de tab sin perder lo escrito', async () => {
    const user = userEvent.setup()
    render(<AdminMenu email={EMAIL} onSignOut={onSignOut} />)
    const checkIn = screen.getByRole('tab', { name: 'Check-in' })

    expect(checkIn).toHaveAttribute('aria-selected', 'true')
    await user.type(screen.getByLabelText('RUT o ID de registro'), '123')
    await user.click(screen.getByRole('tab', { name: 'Gestión' }))
    expect(screen.getByRole('region', { name: 'Reenviar comprobante' })).toBeInTheDocument()

    await user.keyboard('{ArrowLeft}')
    expect(checkIn).toHaveFocus()
    expect(screen.getByLabelText('RUT o ID de registro')).toHaveValue('123')
  })
})
