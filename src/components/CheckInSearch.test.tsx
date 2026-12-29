import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeRegisteredPerson } from '../domain/testUtils'
import type { RegistrationLookupResult } from '../infra/registrationLookup'
import { CheckInSearch } from './CheckInSearch'

const mocks = vi.hoisted(() => ({
  fetchRegistration: vi.fn(),
  setCheckIn: vi.fn(),
  findRegistrationIdsByRut: vi.fn(),
  startQrScanner: vi.fn(),
  stop: vi.fn(),
}))
vi.mock('../infra/registrationLookup', () => ({ fetchRegistration: mocks.fetchRegistration }))
vi.mock('../infra/checkIn', () => ({ setCheckIn: mocks.setCheckIn }))
vi.mock('../infra/registrationSearch', () => ({ findRegistrationIdsByRut: mocks.findRegistrationIdsByRut }))
vi.mock('../infra/qrScanner', () => ({ startQrScanner: mocks.startQrScanner }))

const ID = '3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70'
const OTHER = '7a1b2c3d-1111-4222-8333-944445555666'
const RUT = '12.345.678-5'
const onSignOut = vi.fn()
let emit: (text: string) => void

const found = (checkedIn: boolean, name?: string): RegistrationLookupResult => ({
  kind: 'found',
  people: [
    makeRegisteredPerson({ checkedIn, ...(name && { fullName: name }) }),
    makeRegisteredPerson({ fullName: 'Luis Pérez', isPrincipal: false, phone: null, checkedIn }),
  ],
})

beforeEach(() => {
  mocks.fetchRegistration.mockResolvedValue(found(false))
  mocks.findRegistrationIdsByRut.mockResolvedValue({ kind: 'found', ids: [ID] })
  mocks.startQrScanner.mockImplementation(async (_video: HTMLVideoElement, onCode: (text: string) => void) => {
    emit = onCode
    return { stop: mocks.stop }
  })
})

afterEach(() => {
  vi.clearAllMocks()
})

function renderSearch() {
  const view = render(<CheckInSearch active onSignOut={onSignOut} />)
  return { ...view, user: userEvent.setup() }
}

async function search(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.type(screen.getByLabelText('RUT o ID de registro'), text)
  await user.click(screen.getByRole('button', { name: 'Buscar' }))
}

const people = () => screen.findByRole('list', { name: 'Personas inscritas' })
const checkInButton = () => screen.getByRole('button', { name: 'Registrar ingreso del grupo' })

describe('CheckInSearch · búsqueda', () => {
  it('BU-11: entrada no válida muestra el error y no consulta', async () => {
    const { user } = renderSearch()

    await search(user, 'hola')

    expect(screen.getByText('Escribe un RUT o un ID de registro válido')).toBeInTheDocument()
    expect(mocks.fetchRegistration).not.toHaveBeenCalled()
    expect(mocks.findRegistrationIdsByRut).not.toHaveBeenCalled()
  })

  it('BU-12: por ID muestra el resultado', async () => {
    const { user } = renderSearch()

    await search(user, ID)

    expect(within(await people()).getAllByRole('listitem')).toHaveLength(2)
    expect(mocks.fetchRegistration).toHaveBeenCalledWith(ID)
    expect(mocks.findRegistrationIdsByRut).not.toHaveBeenCalled()
  })

  it('BU-13: por RUT muestra a todo el grupo', async () => {
    const { user } = renderSearch()

    await search(user, RUT)

    expect(within(await people()).getByText('Luis Pérez')).toBeInTheDocument()
    expect(mocks.findRegistrationIdsByRut).toHaveBeenCalledWith('12345678-5')
    expect(mocks.fetchRegistration).toHaveBeenCalledWith(ID)
  })

  it('BU-14: con dos inscripciones deja elegir', async () => {
    mocks.findRegistrationIdsByRut.mockResolvedValue({ kind: 'found', ids: [ID, OTHER] })
    mocks.fetchRegistration.mockImplementation(async (id: string) =>
      found(false, id === ID ? 'Ana Soto' : 'Pedro Rojas'),
    )
    const { user } = renderSearch()

    await search(user, RUT)
    await user.click(await screen.findByRole('button', { name: /Pedro Rojas/ }))

    expect(within(await people()).getByText('Pedro Rojas')).toBeInTheDocument()
  })

  it.each([
    ['not_found', 'No encontramos una inscripción.'],
    ['error', 'No pudimos buscar. Intenta de nuevo.'],
  ] as const)('BU-15: %s muestra la alerta y conserva lo escrito', async (kind, message) => {
    mocks.findRegistrationIdsByRut.mockResolvedValue({ kind })
    const { user } = renderSearch()

    await search(user, RUT)

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByLabelText('RUT o ID de registro')).toHaveValue(RUT)
  })

  it('BU-15: forbidden cierra la sesión como expirada', async () => {
    mocks.findRegistrationIdsByRut.mockResolvedValue({ kind: 'forbidden' })
    const { user } = renderSearch()

    await search(user, RUT)

    expect(onSignOut).toHaveBeenCalledWith({ expired: true })
  })
})

describe('CheckInSearch · check-in', () => {
  it('BU-16: registra, recarga y muestra el toast; luego deshace', async () => {
    mocks.setCheckIn.mockResolvedValue({ kind: 'ok' })
    mocks.fetchRegistration.mockResolvedValueOnce(found(false)).mockResolvedValueOnce(found(true))
    const { user } = renderSearch()
    await search(user, ID)
    await people()

    await user.click(checkInButton())
    expect(mocks.setCheckIn).toHaveBeenCalledWith(ID, true)
    expect(await screen.findByRole('status')).toHaveTextContent('Ingreso registrado')

    await user.click(screen.getByRole('button', { name: 'Deshacer ingreso' }))
    expect(mocks.setCheckIn).toHaveBeenLastCalledWith(ID, false)
    expect(await screen.findByText('Ingreso deshecho')).toBeInTheDocument()
  })

  it('BU-16: si la recarga falla tras guardar, hay toast y "Reintentar" sin repetir el check-in', async () => {
    mocks.setCheckIn.mockResolvedValue({ kind: 'ok' })
    mocks.fetchRegistration.mockResolvedValueOnce(found(false)).mockResolvedValueOnce({ kind: 'error' })
    const { user } = renderSearch()
    await search(user, ID)
    await people()

    await user.click(checkInButton())
    expect(await screen.findByRole('status')).toHaveTextContent('Ingreso registrado')
    expect(screen.getByRole('alert')).toHaveTextContent('No pudimos cargar la inscripción.')
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))

    await people()
    expect(mocks.setCheckIn).toHaveBeenCalledTimes(1)
  })

  it('BU-17: un error muestra el mensaje y ningún toast', async () => {
    mocks.setCheckIn.mockResolvedValue({ kind: 'error' })
    const { user } = renderSearch()
    await search(user, ID)
    await people()

    await user.click(checkInButton())

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos guardar el ingreso. Intenta de nuevo.')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})

describe('CheckInSearch · volver', () => {
  it('BU-18: tras escribir, vuelve a la búsqueda limpia', async () => {
    const { user } = renderSearch()
    await search(user, ID)
    await people()

    await user.click(screen.getByRole('button', { name: 'Volver' }))

    expect(screen.getByLabelText('RUT o ID de registro')).toHaveValue('')
    expect(mocks.startQrScanner).not.toHaveBeenCalled()
  })

  it('BU-18: tras escanear, reabre la cámara en el mismo modo', async () => {
    const { user } = renderSearch()
    await user.click(screen.getByRole('button', { name: 'Escanear carnet' }))
    await act(async () => emit('https://portal.sidiv.registrocivil.cl/docstatus?RUN=12345678-5'))
    await people()

    await user.click(screen.getByRole('button', { name: 'Volver' }))

    expect(screen.getByText('Pon el código QR del carnet dentro del marco azul.')).toBeInTheDocument()
    expect(mocks.startQrScanner).toHaveBeenCalledTimes(2)
  })

  it('BU-18: "Volver" queda deshabilitado mientras guarda, así el error no se pierde', async () => {
    let resolve: (r: { kind: 'error' }) => void = () => {}
    mocks.setCheckIn.mockReturnValue(new Promise((r) => (resolve = r)))
    const { user } = renderSearch()
    await search(user, ID)
    await people()
    await user.click(checkInButton())

    expect(screen.getByRole('button', { name: 'Volver' })).toBeDisabled()
    await act(async () => resolve({ kind: 'error' }))

    expect(screen.getByRole('alert')).toHaveTextContent('No pudimos guardar el ingreso.')
    expect(screen.getByRole('button', { name: 'Volver' })).toBeEnabled()
  })

  it('BU-18: "Volver" quita el toast para que no quede sobre otro grupo', async () => {
    mocks.setCheckIn.mockResolvedValue({ kind: 'ok' })
    const { user } = renderSearch()
    await search(user, ID)
    await people()
    await user.click(checkInButton())
    await screen.findByText('Ingreso registrado')

    await user.click(screen.getByRole('button', { name: 'Volver' }))

    expect(screen.queryByText('Ingreso registrado')).not.toBeInTheDocument()
  })

  it('BU-20: al dejar de estar activo apaga la cámara', async () => {
    const { user, rerender } = renderSearch()
    await user.click(screen.getByRole('button', { name: 'Escanear comprobante' }))

    rerender(<CheckInSearch active={false} onSignOut={onSignOut} />)

    expect(mocks.stop).toHaveBeenCalled()
  })
})
