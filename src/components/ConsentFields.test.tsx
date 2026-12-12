import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { ConsentState } from '../domain/consent'
import { ConsentFields } from './ConsentFields'

const NONE: ConsentState = { acceptedTerms: false, acceptedPrivacy: false, acceptedImages: false }

function Harness({ errors = {} }: { errors?: Parameters<typeof ConsentFields>[0]['errors'] }) {
  const [consent, setConsent] = useState(NONE)
  return <ConsentFields consent={consent} errors={errors} onChange={setConsent} />
}

describe('ConsentFields', () => {
  it('PV-14: muestra tres casillas sin marcar', () => {
    render(<Harness />)

    const boxes = screen.getAllByRole('checkbox')
    expect(boxes).toHaveLength(3)
    boxes.forEach((box) => expect(box).not.toBeChecked())
    expect(screen.getByRole('button', { name: 'Política de Privacidad' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Términos y Condiciones' })).toBeInTheDocument()
  })

  it('incluye la declaración de autorización de los inscritos y de los menores', () => {
    render(<Harness />)
    expect(screen.getByText(/cuento con la autorización de las personas que estoy inscribiendo/i)).toBeInTheDocument()
  })

  it('PV-26: ofrece abrir cada documento en una página nueva', () => {
    render(<Harness />)

    const links = screen.getAllByRole('link', { name: /página nueva/i })
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/privacidad', '/terminos'])
    links.forEach((l) => {
      expect(l).toHaveAttribute('target', '_blank')
      expect(l.getAttribute('rel')).toContain('noopener')
    })
  })

  it('TC-09: el enlace de términos abre los términos, no la política', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: 'Términos y Condiciones' }))

    expect(screen.getByRole('dialog', { name: 'Términos y Condiciones' })).toBeInTheDocument()
  })

  it('TC-11: leer el documento no marca la casilla', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: 'Términos y Condiciones' }))
    await user.click(screen.getByRole('button', { name: 'Cerrar' }))

    expect(screen.getByRole('checkbox', { name: /Términos y Condiciones/ })).not.toBeChecked()
  })

  it('expone cada error en su casilla', () => {
    render(<Harness errors={{ acceptedTerms: 'Debes aceptar los Términos y Condiciones para continuar' }} />)

    const terms = screen.getByRole('checkbox', { name: /Términos y Condiciones/ })
    expect(terms).toHaveAttribute('aria-invalid', 'true')
    expect(terms).toHaveAccessibleDescription(/Debes aceptar los Términos y Condiciones para continuar/)
    expect(screen.getByRole('checkbox', { name: /Política de Privacidad/ })).toHaveAttribute('aria-invalid', 'false')
  })

  it('U-36: las casillas miden al menos 24 px (size-6)', () => {
    render(<Harness />)
    for (const box of screen.getAllByRole('checkbox')) expect(box).toHaveClass('size-6')
  })
})
