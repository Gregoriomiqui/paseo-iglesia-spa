import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeRegisteredPerson } from '../domain/testUtils'
import { CheckInPanel } from './CheckInPanel'

const onSetCheckIn = vi.fn()

afterEach(() => {
  vi.clearAllMocks()
})

describe('CheckInPanel', () => {
  it('AD-33: si alguien no ha ingresado y el pago está confirmado, ofrece registrar el ingreso sin aviso', () => {
    render(
      <CheckInPanel
        people={[makeRegisteredPerson({ checkedIn: true }), makeRegisteredPerson({ fullName: 'Luis', checkedIn: false })]}
        onSetCheckIn={onSetCheckIn}
      />,
    )

    expect(screen.getByRole('region', { name: 'Check-in del grupo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Registrar ingreso del grupo' })).toBeEnabled()
    expect(screen.queryByText('Grupo ingresado')).not.toBeInTheDocument()
    expect(screen.queryByText('El pago aún no está confirmado.')).not.toBeInTheDocument()
  })

  it('AD-34: si todos ingresaron muestra "Grupo ingresado" y "Deshacer ingreso"', () => {
    render(
      <CheckInPanel
        people={[makeRegisteredPerson({ checkedIn: true }), makeRegisteredPerson({ fullName: 'Luis', checkedIn: true })]}
        onSetCheckIn={onSetCheckIn}
      />,
    )

    expect(screen.getByText('Grupo ingresado')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deshacer ingreso' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Registrar ingreso del grupo' })).not.toBeInTheDocument()
  })

  it('AD-35: con pago pendiente avisa, pero deja registrar el ingreso', () => {
    render(
      <CheckInPanel
        people={[makeRegisteredPerson({ paymentStatus: 'PENDIENTE' }), makeRegisteredPerson({ fullName: 'Luis' })]}
        onSetCheckIn={onSetCheckIn}
      />,
    )

    expect(screen.getByText('El pago aún no está confirmado.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Registrar ingreso del grupo' })).toBeEnabled()
  })
})
