import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeRegisteredPerson } from '../domain/testUtils'
import type { RegistrationLookupResult } from '../infra/registrationLookup'
import { RegistrationLookupPage } from './RegistrationLookupPage'

const { fetchRegistration, setCheckIn, auth } = vi.hoisted(() => ({
  fetchRegistration: vi.fn(),
  setCheckIn: vi.fn(),
  auth: { getSessionEmail: vi.fn(), checkIsAdmin: vi.fn(), onAuthChange: vi.fn(), signOut: vi.fn() },
}))
vi.mock('../infra/registrationLookup', () => ({ fetchRegistration }))
vi.mock('../infra/checkIn', () => ({ setCheckIn }))
vi.mock('../infra/adminAuth', () => auth)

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
  auth.getSessionEmail.mockResolvedValue(null)
  auth.onAuthChange.mockReturnValue(() => {})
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

describe('RegistrationLookupPage · check-in', () => {
  const CHECK_IN_TITLE = 'Check-in del grupo'

  function signInAsAdmin() {
    auth.getSessionEmail.mockResolvedValue('admin@iglesia.cl')
    auth.checkIsAdmin.mockResolvedValue(true)
  }

  function withCheckIn(checkedIn: boolean): RegistrationLookupResult {
    return { kind: 'found', people: [makeRegisteredPerson({ checkedIn }), makeRegisteredPerson({ fullName: 'Luis Pérez', isPrincipal: false, checkedIn })] }
  }

  it('AD-32: sin sesión de admin la página no muestra nada de check-in', async () => {
    render(<RegistrationLookupPage registrationId={ID} />)

    expect(await screen.findByText('Ana Pérez')).toBeInTheDocument()
    expect(screen.queryByText(CHECK_IN_TITLE)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /ingreso/ })).not.toBeInTheDocument()
  })

  it('AD-32: con una cuenta que no es admin tampoco', async () => {
    auth.getSessionEmail.mockResolvedValue('otra@iglesia.cl')
    auth.checkIsAdmin.mockResolvedValue(false)
    render(<RegistrationLookupPage registrationId={ID} />)

    expect(await screen.findByText('Ana Pérez')).toBeInTheDocument()
    await waitFor(() => expect(auth.checkIsAdmin).toHaveBeenCalled())
    expect(screen.queryByText(CHECK_IN_TITLE)).not.toBeInTheDocument()
  })

  it('AD-36: "Registrar ingreso del grupo" guarda, recarga y muestra "Ya ingresó"', async () => {
    signInAsAdmin()
    fetchRegistration.mockResolvedValueOnce(withCheckIn(false))
    let finishReload: (r: RegistrationLookupResult) => void = () => {}
    fetchRegistration.mockReturnValueOnce(new Promise((r) => (finishReload = r)))
    setCheckIn.mockResolvedValue({ kind: 'ok' })
    render(<RegistrationLookupPage registrationId={ID} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Registrar ingreso del grupo' }))

    expect(setCheckIn).toHaveBeenCalledWith(ID, true)
    expect(await screen.findByRole('button', { name: 'Guardando…' })).toBeDisabled()
    expect(fetchRegistration).toHaveBeenCalledTimes(2)
    // Durante la recarga se mantiene la vista, sin esqueleto.
    expect(screen.getByText('Ana Pérez')).toBeInTheDocument()
    expect(screen.queryByText('Cargando inscripción…')).not.toBeInTheDocument()

    await act(async () => finishReload(withCheckIn(true)))

    expect(screen.getAllByText('Ya ingresó')).toHaveLength(2)
    expect(screen.getByText('Grupo ingresado')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deshacer ingreso' })).toBeEnabled()
  })

  it('AD-37: "Deshacer ingreso" guarda false y muestra "Sin ingreso"', async () => {
    signInAsAdmin()
    fetchRegistration.mockResolvedValueOnce(withCheckIn(true)).mockResolvedValueOnce(withCheckIn(false))
    setCheckIn.mockResolvedValue({ kind: 'ok' })
    render(<RegistrationLookupPage registrationId={ID} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Deshacer ingreso' }))

    expect(setCheckIn).toHaveBeenCalledWith(ID, false)
    expect(await screen.findByRole('button', { name: 'Registrar ingreso del grupo' })).toBeEnabled()
    expect(screen.getAllByText('Sin ingreso')).toHaveLength(2)
  })

  it('AD-36: si la recarga falla muestra el error de la página con "Reintentar"', async () => {
    signInAsAdmin()
    fetchRegistration.mockResolvedValueOnce(withCheckIn(false)).mockResolvedValueOnce({ kind: 'error' })
    setCheckIn.mockResolvedValue({ kind: 'ok' })
    render(<RegistrationLookupPage registrationId={ID} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Registrar ingreso del grupo' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar la inscripción.')
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })

  it.each([
    ['forbidden', 'Tu cuenta no tiene permisos para registrar el ingreso.'],
    ['not_found', 'No encontramos esta inscripción.'],
    ['error', 'No pudimos guardar el ingreso. Intenta de nuevo.'],
  ] as const)('AD-38: setCheckIn → %s muestra la alerta y rehabilita el botón', async (kind, message) => {
    signInAsAdmin()
    setCheckIn.mockResolvedValue({ kind })
    render(<RegistrationLookupPage registrationId={ID} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Registrar ingreso del grupo' }))

    const panel = screen.getByRole('region', { name: CHECK_IN_TITLE })
    expect(await within(panel).findByRole('alert')).toHaveTextContent(message)
    expect(within(panel).getByRole('button', { name: 'Registrar ingreso del grupo' })).toBeEnabled()
    expect(fetchRegistration).toHaveBeenCalledTimes(1)
  })

  it('AD-39: un doble toque llama a setCheckIn una sola vez', async () => {
    signInAsAdmin()
    setCheckIn.mockReturnValue(new Promise(() => {}))
    render(<RegistrationLookupPage registrationId={ID} />)

    await userEvent.dblClick(await screen.findByRole('button', { name: 'Registrar ingreso del grupo' }))

    expect(setCheckIn).toHaveBeenCalledTimes(1)
  })
})
