import { render, screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registerExempt } from '../infra/adminActions'
import { fetchSeatsTaken } from '../infra/transportAvailability'
import { ExemptRegistrationCard } from './ExemptRegistrationCard'

vi.mock('../infra/adminActions', () => ({ registerExempt: vi.fn() }))
vi.mock('../infra/transportAvailability', () => ({ fetchSeatsTaken: vi.fn() }))

const onSignOut = vi.fn()

beforeEach(() => {
  vi.mocked(fetchSeatsTaken).mockResolvedValue(10)
})

afterEach(() => {
  vi.clearAllMocks()
})

function renderCard() {
  render(<ExemptRegistrationCard onSignOut={onSignOut} />)
  return { user: userEvent.setup(), card: screen.getByRole('region', { name: 'Inscribir persona eximida de pago' }) }
}

async function fillValid(user: UserEvent, card: HTMLElement, { age = '9', transport = 'Sí' } = {}) {
  const q = within(card)
  await user.type(q.getByLabelText('Nombre'), 'David')
  await user.type(q.getByLabelText('Apellido'), 'Pérez')
  await user.type(q.getByLabelText('RUT'), '12.345.678-5')
  await user.click(q.getByRole('radio', { name: 'Masculino' }))
  await user.type(q.getByLabelText(/^Edad/), age)
  await user.type(q.getByLabelText(/^Teléfono/), '9 4039 9854')
  await user.type(q.getByLabelText(/^Correo/), 'apoderado@gmail.com')
  await user.click(q.getByRole('radio', { name: transport }))
}

const submit = (user: UserEvent, card: HTMLElement) =>
  user.click(within(card).getByRole('button', { name: 'Inscribir sin pago' }))

describe('ExemptRegistrationCard', () => {
  it('EX-11: con el formulario vacío muestra los errores y no envía nada', async () => {
    const { user, card } = renderCard()

    await submit(user, card)

    const q = within(card)
    expect(q.getByText('Ingresa el nombre')).toBeInTheDocument()
    expect(q.getByText('Ingresa el apellido')).toBeInTheDocument()
    expect(q.getByText('Ingresa el RUT')).toBeInTheDocument()
    expect(q.getByText('Selecciona el sexo')).toBeInTheDocument()
    expect(q.getByText(/Ingresa una edad válida/)).toBeInTheDocument()
    expect(q.getByText('Ingresa el teléfono')).toBeInTheDocument()
    expect(q.getByText('Ingresa el correo')).toBeInTheDocument()
    expect(q.getByText('Indica si viajará en el bus')).toBeInTheDocument()
    expect(registerExempt).not.toHaveBeenCalled()
  })

  it('EX-12: con datos válidos envía el JSON de Make, confirma y vacía el formulario', async () => {
    vi.mocked(registerExempt).mockResolvedValue({ kind: 'ok' })
    const { user, card } = renderCard()
    await fillValid(user, card)

    await submit(user, card)

    expect(registerExempt).toHaveBeenCalledWith({
      participants: [
        {
          nameAndLastName: 'David Pérez',
          rut: '12345678-5',
          age: 9,
          sex: 'masculino',
          phone: '+56940399854',
          email: 'apoderado@gmail.com',
          needsTransport: true,
        },
      ],
    })
    expect(await within(card).findByRole('status')).toHaveTextContent(
      'David Pérez quedó inscrito sin pago. Make enviará el comprobante a apoderado@gmail.com.',
    )
    expect(within(card).getByLabelText('Nombre')).toHaveValue('')
    expect(within(card).getByLabelText('RUT')).toHaveValue('')
    expect(within(card).getByRole('radio', { name: 'Masculino' })).not.toBeChecked()
  })

  it.each([
    ['duplicate', 'Esta persona ya está inscrita (RUT 12345678-5).'],
    ['error', 'No pudimos inscribir a esta persona. Intenta de nuevo.'],
  ] as const)('EX-13: %s muestra la alerta y conserva los datos', async (kind, message) => {
    vi.mocked(registerExempt).mockResolvedValue({ kind })
    const { user, card } = renderCard()
    await fillValid(user, card)

    await submit(user, card)

    expect(await within(card).findByRole('alert')).toHaveTextContent(message)
    expect(within(card).getByLabelText('Nombre')).toHaveValue('David')
    expect(within(card).getByRole('button', { name: 'Inscribir sin pago' })).toBeEnabled()
  })

  it('EX-14: doble clic envía una sola vez y el botón queda en "Inscribiendo…"', async () => {
    vi.mocked(registerExempt).mockReturnValue(new Promise(() => {}))
    const { user, card } = renderCard()
    await fillValid(user, card)

    await user.dblClick(within(card).getByRole('button', { name: 'Inscribir sin pago' }))

    expect(registerExempt).toHaveBeenCalledTimes(1)
    expect(within(card).getByRole('button', { name: 'Inscribiendo…' })).toBeDisabled()
  })

  it('EX-15: con el bus lleno, "Sí" se deshabilita salvo para un menor de 6 años', async () => {
    vi.mocked(fetchSeatsTaken).mockResolvedValue(65)
    const { user, card } = renderCard()
    const q = within(card)
    const yes = () => q.getByRole('radio', { name: 'Sí' })

    await user.type(q.getByLabelText(/^Edad/), '9')
    await vi.waitFor(() => expect(yes()).toBeDisabled())

    await user.clear(q.getByLabelText(/^Edad/))
    await user.type(q.getByLabelText(/^Edad/), '4')
    expect(yes()).toBeEnabled()
    expect(fetchSeatsTaken).toHaveBeenCalledTimes(1)
  })

  it('EX-16: si no se pudo leer el cupo, "Sí" queda habilitado', async () => {
    vi.mocked(fetchSeatsTaken).mockResolvedValue(null)
    const { user, card } = renderCard()

    await user.type(within(card).getByLabelText(/^Edad/), '30')

    expect(within(card).getByRole('radio', { name: 'Sí' })).toBeEnabled()
  })

  it('EX-17: unauthorized cierra la sesión como expirada', async () => {
    vi.mocked(registerExempt).mockResolvedValue({ kind: 'unauthorized' })
    const { user, card } = renderCard()
    await fillValid(user, card)

    await submit(user, card)

    await vi.waitFor(() => expect(onSignOut).toHaveBeenCalledWith({ expired: true }))
  })
})
