import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { organization } from '../content/legal/organization'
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

  it('U-48: indica el correo de tesorería para más información o dudas', () => {
    render(<SuccessScreen email="maria@gmail.com" participantCount={1} total={9000} />)

    expect(screen.getByText(/Para más información o dudas, escribe a/)).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'tesoreriacymlaflorida@gmail.com' })
    expect(link).toHaveAttribute('href', `mailto:${organization.privacyEmail}`)
  })
})
