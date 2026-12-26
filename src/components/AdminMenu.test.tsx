import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeRegisteredPerson } from '../domain/testUtils'
import { approveVoucher, resendReceipt } from '../infra/adminActions'
import { fetchRegistration, type RegistrationLookupResult } from '../infra/registrationLookup'
import { AdminMenu } from './AdminMenu'

vi.mock('../infra/adminActions', () => ({ approveVoucher: vi.fn(), resendReceipt: vi.fn() }))
vi.mock('../infra/registrationLookup', () => ({ fetchRegistration: vi.fn() }))

const ID = '3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70'
const EMAIL = 'admin@iglesia.cl'
const onSignOut = vi.fn()

function group(paymentStatus: string): RegistrationLookupResult {
  return {
    kind: 'found',
    people: [
      makeRegisteredPerson({ fullName: 'Luis Pérez', isPrincipal: false, paymentStatus }),
      makeRegisteredPerson({ fullName: 'Ana Pérez', isPrincipal: true, paymentStatus }),
      makeRegisteredPerson({ fullName: 'Marta Soto', isPrincipal: false, paymentStatus }),
    ],
  }
}

beforeEach(() => {
  vi.mocked(fetchRegistration).mockResolvedValue(group('PENDIENTE'))
})

afterEach(() => {
  vi.clearAllMocks()
})

function renderMenu() {
  render(<AdminMenu email={EMAIL} onSignOut={onSignOut} />)
  return {
    user: userEvent.setup(),
    approveCard: screen.getByRole('region', { name: 'Validar voucher manualmente' }),
    resendCard: screen.getByRole('region', { name: 'Reenviar comprobante' }),
  }
}

async function searchRegistration(user: ReturnType<typeof userEvent.setup>, card: HTMLElement, id = ID) {
  await user.type(within(card).getByLabelText('ID de registro'), id)
  await user.click(within(card).getByRole('button', { name: 'Buscar inscripción' }))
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
  it('AD-22: un ID con formato inválido muestra el error de campo y no consulta nada', async () => {
    const { user, approveCard } = renderMenu()

    await searchRegistration(user, approveCard, 'no-es-un-uuid')

    expect(within(approveCard).getByText('El ID de registro no es válido')).toBeInTheDocument()
    expect(within(approveCard).getByLabelText('ID de registro')).toHaveAttribute('aria-invalid', 'true')
    expect(fetchRegistration).not.toHaveBeenCalled()
    expect(approveVoucher).not.toHaveBeenCalled()
  })

  it('AD-23: con pago pendiente muestra el resumen del grupo y aún no aprueba', async () => {
    const { user, approveCard } = renderMenu()

    await searchRegistration(user, approveCard, `  ${ID}  `)

    expect(fetchRegistration).toHaveBeenCalledWith(ID)
    expect(await within(approveCard).findByText('Grupo de Ana Pérez · 3 personas')).toBeInTheDocument()
    expect(within(approveCard).getByText('Pago en revisión')).toBeInTheDocument()
    expect(within(approveCard).queryByText('El pago de este grupo ya figura como confirmado.')).not.toBeInTheDocument()
    expect(approveVoucher).not.toHaveBeenCalled()
  })

  it('AD-23: sin contacto principal usa a la primera persona; con una sola persona dice "1 persona"', async () => {
    vi.mocked(fetchRegistration).mockResolvedValue({
      kind: 'found',
      people: [makeRegisteredPerson({ fullName: 'Luis Pérez', isPrincipal: false })],
    })
    const { user, approveCard } = renderMenu()

    await searchRegistration(user, approveCard)

    expect(await within(approveCard).findByText('Grupo de Luis Pérez · 1 persona')).toBeInTheDocument()
  })

  it('AD-24: con pago confirmado avisa, pero deja aprobar', async () => {
    vi.mocked(fetchRegistration).mockResolvedValue(group('APROBADO'))
    const { user, approveCard } = renderMenu()

    await searchRegistration(user, approveCard)

    expect(await within(approveCard).findByText('El pago de este grupo ya figura como confirmado.')).toBeInTheDocument()
    expect(within(approveCard).getByText('Pago confirmado')).toBeInTheDocument()
    expect(within(approveCard).getByRole('button', { name: 'Aprobar pago' })).toBeEnabled()
  })

  it('AD-25: "Cancelar" vuelve al paso 1 conservando el ID y sin llamar a Make', async () => {
    const { user, approveCard } = renderMenu()
    await searchRegistration(user, approveCard)

    await user.click(await within(approveCard).findByRole('button', { name: 'Cancelar' }))

    expect(within(approveCard).getByLabelText('ID de registro')).toHaveValue(ID)
    expect(within(approveCard).queryByText(/^Grupo de/)).not.toBeInTheDocument()
    expect(approveVoucher).not.toHaveBeenCalled()
  })

  it('AD-26: "Aprobar pago" → ok confirma y deja el formulario vacío', async () => {
    vi.mocked(approveVoucher).mockResolvedValue({ kind: 'ok' })
    const { user, approveCard } = renderMenu()
    await searchRegistration(user, approveCard)

    await user.click(await within(approveCard).findByRole('button', { name: 'Aprobar pago' }))

    expect(approveVoucher).toHaveBeenCalledWith(ID)
    expect(await within(approveCard).findByRole('status')).toHaveTextContent(
      'Pago aprobado. Make enviará el comprobante al grupo.',
    )
    expect(within(approveCard).getByLabelText('ID de registro')).toHaveValue('')
  })

  it.each([
    ['not_found', 'Make no encontró esta inscripción.'],
    ['error', 'No pudimos aprobar el pago. Intenta de nuevo.'],
  ] as const)('AD-26: "Aprobar pago" → %s muestra la alerta y permite reintentar', async (kind, message) => {
    vi.mocked(approveVoucher).mockResolvedValue({ kind })
    const { user, approveCard } = renderMenu()
    await searchRegistration(user, approveCard)

    await user.click(await within(approveCard).findByRole('button', { name: 'Aprobar pago' }))

    expect(await within(approveCard).findByRole('alert')).toHaveTextContent(message)
    expect(within(approveCard).getByRole('button', { name: 'Aprobar pago' })).toBeEnabled()
  })

  it('AD-26: doble clic en "Aprobar pago" llama a Make una sola vez', async () => {
    vi.mocked(approveVoucher).mockReturnValue(new Promise(() => {}))
    const { user, approveCard } = renderMenu()
    await searchRegistration(user, approveCard)

    await user.dblClick(await within(approveCard).findByRole('button', { name: 'Aprobar pago' }))

    expect(approveVoucher).toHaveBeenCalledTimes(1)
    expect(within(approveCard).getByRole('button', { name: 'Aprobando…' })).toBeDisabled()
  })

  it('AD-27: fetchRegistration → not_found muestra que no existe', async () => {
    vi.mocked(fetchRegistration).mockResolvedValue({ kind: 'not_found' })
    const { user, approveCard } = renderMenu()

    await searchRegistration(user, approveCard)

    expect(await within(approveCard).findByRole('alert')).toHaveTextContent('No encontramos esta inscripción.')
    expect(within(approveCard).getByLabelText('ID de registro')).toHaveValue(ID)
  })

  it('AD-27: fetchRegistration → error muestra la alerta y "Reintentar" vuelve a consultar', async () => {
    vi.mocked(fetchRegistration).mockResolvedValueOnce({ kind: 'error' })
    const { user, approveCard } = renderMenu()
    await searchRegistration(user, approveCard)

    expect(await within(approveCard).findByRole('alert')).toHaveTextContent('No pudimos cargar la inscripción.')
    await user.click(within(approveCard).getByRole('button', { name: 'Reintentar' }))

    expect(await within(approveCard).findByText('Grupo de Ana Pérez · 3 personas')).toBeInTheDocument()
    expect(fetchRegistration).toHaveBeenCalledTimes(2)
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
    await searchRegistration(user, approveCard)

    await user.click(await within(approveCard).findByRole('button', { name: 'Aprobar pago' }))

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
