import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeRegisteredPerson } from '../domain/testUtils'
import type { RegistrationLookupResult } from '../infra/registrationLookup'
import { RegistrationLookupPage } from './RegistrationLookupPage'

const { fetchRegistration } = vi.hoisted(() => ({ fetchRegistration: vi.fn() }))
vi.mock('../infra/registrationLookup', () => ({ fetchRegistration }))

const ID = '3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70'
const NOT_FOUND = 'No encontramos esta inscripción. Revisa que el enlace o QR esté completo.'

const group: RegistrationLookupResult = {
  kind: 'found',
  people: [
    makeRegisteredPerson(),
    makeRegisteredPerson({
      fullName: 'Luis Pérez',
      isPrincipal: false,
      phone: null,
      age: 4,
      needsTransport: false,
      rutMasked: '25.111.***-3',
    }),
    makeRegisteredPerson({ fullName: 'Marta Soto', isPrincipal: false, phone: null, paymentStatus: 'APROBADO MANUAL' }),
  ],
}

beforeEach(() => {
  fetchRegistration.mockResolvedValue(group)
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('RegistrationLookupPage', () => {
  it('RL-13: muestra el estado de carga mientras consulta', () => {
    fetchRegistration.mockReturnValue(new Promise(() => {}))
    render(<RegistrationLookupPage registrationId={ID} />)

    expect(screen.getByRole('heading', { level: 1, name: 'Tu inscripción al paseo' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Cargando inscripción…')
    expect(fetchRegistration).toHaveBeenCalledWith(ID)
  })

  it('RL-13: la página queda marcada como ocupada mientras carga, también al reintentar', async () => {
    const user = userEvent.setup()
    let resolve: (r: RegistrationLookupResult) => void = () => {}
    fetchRegistration.mockResolvedValueOnce({ kind: 'error' }).mockReturnValueOnce(
      new Promise<RegistrationLookupResult>((r) => {
        resolve = r
      }),
    )
    render(<RegistrationLookupPage registrationId={ID} />)

    expect(screen.getByRole('main')).toHaveAttribute('aria-busy', 'true')
    await screen.findByRole('alert')
    expect(screen.getByRole('main')).toHaveAttribute('aria-busy', 'false')

    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(screen.getByRole('main')).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('Cargando inscripción…')
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument()

    await act(async () => resolve(group))
    expect(screen.getByRole('main')).toHaveAttribute('aria-busy', 'false')
  })

  it('RL-14: muestra el grupo con el principal primero y solo su teléfono', async () => {
    render(<RegistrationLookupPage registrationId={ID} />)

    expect(await screen.findByText('Pago confirmado')).toBeInTheDocument()
    expect(screen.getByText(/15 dic 2026, 00:58/)).toBeInTheDocument()

    const items = within(screen.getByRole('list', { name: 'Personas inscritas' })).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('Ana Pérez')
    expect(items[0]).toHaveTextContent('Contacto principal')
    expect(items[0]).toHaveTextContent('Bus: Sí')
    expect(items[1]).toHaveTextContent('RUT 25.111.***-3')
    expect(items[1]).toHaveTextContent('4 años')
    expect(items[1]).toHaveTextContent('Bus: No')
    expect(items[1]).not.toHaveTextContent('Contacto principal')
    for (const item of items) expect(item).toHaveTextContent('Sin ingreso')

    const phoneLinks = screen.getAllByRole('link', { name: /\+56 9/ })
    expect(phoneLinks).toHaveLength(1)
    expect(phoneLinks[0]).toHaveAttribute('href', 'tel:+56912345678')
  })

  it('RL-15: pago en revisión si alguien está pendiente; muestra quién ya ingresó', async () => {
    fetchRegistration.mockResolvedValue({
      kind: 'found',
      people: [
        makeRegisteredPerson({ checkedIn: true }),
        makeRegisteredPerson({ fullName: 'Luis Pérez', isPrincipal: false, phone: null, paymentStatus: 'PENDIENTE' }),
      ],
    })
    render(<RegistrationLookupPage registrationId={ID} />)

    expect(await screen.findByText('Pago en revisión')).toBeInTheDocument()
    const items = screen.getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Ya ingresó')
    expect(items[1]).toHaveTextContent('Sin ingreso')
  })

  it('RL-15: sin contacto principal muestra la lista igual, sin teléfono', async () => {
    fetchRegistration.mockResolvedValue({
      kind: 'found',
      people: [makeRegisteredPerson({ isPrincipal: false, phone: null, registeredAt: '2026-12-14 10:00' })],
    })
    render(<RegistrationLookupPage registrationId={ID} />)

    expect(await screen.findByText(/14 dic 2026, 10:00/)).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(screen.queryByRole('link', { name: /\+56/ })).not.toBeInTheDocument()
  })

  it('RL-16: inscripción inexistente muestra el mensaje y el enlace al registro', async () => {
    fetchRegistration.mockResolvedValue({ kind: 'not_found' })
    render(<RegistrationLookupPage registrationId={ID} />)

    expect(await screen.findByText(NOT_FOUND)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir al registro' })).toHaveAttribute('href', '/')
  })

  it('RL-17: un id con formato inválido no consulta', () => {
    render(<RegistrationLookupPage registrationId="REG-0001" />)

    expect(screen.getByText(NOT_FOUND)).toBeInTheDocument()
    expect(fetchRegistration).not.toHaveBeenCalled()
  })

  it('RL-18: ante un error permite reintentar', async () => {
    const user = userEvent.setup()
    fetchRegistration.mockResolvedValueOnce({ kind: 'error' })
    render(<RegistrationLookupPage registrationId={ID} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar la inscripción.')
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByText('Pago confirmado')).toBeInTheDocument()
    expect(fetchRegistration).toHaveBeenCalledTimes(2)
  })

  it('RL-18: una respuesta que llega tras desmontar no hace nada', async () => {
    let resolve: (r: RegistrationLookupResult) => void = () => {}
    fetchRegistration.mockReturnValue(
      new Promise<RegistrationLookupResult>((r) => {
        resolve = r
      }),
    )
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { unmount } = render(<RegistrationLookupPage registrationId={ID} />)

    unmount()
    await act(async () => resolve(group))

    expect(errorSpy).not.toHaveBeenCalled()
    errorSpy.mockRestore()
  })
})
