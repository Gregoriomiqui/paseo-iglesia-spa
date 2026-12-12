import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SuccessScreen } from './SuccessScreen'

describe('SuccessScreen', () => {
  it('U-35: muestra el correo en su propia línea, sin cortarlo en cualquier letra', () => {
    const email = 'nombre.apellido.muy.largo@dominio-de-la-iglesia.cl'
    render(<SuccessScreen email={email} participantCount={2} total={13500} />)

    const emailNode = screen.getByText(email)
    expect(emailNode).not.toHaveClass('break-all')
    expect(emailNode).toHaveClass('[overflow-wrap:anywhere]')
    expect(emailNode).toHaveClass('block')
  })
})
