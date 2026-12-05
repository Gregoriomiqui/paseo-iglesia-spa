import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { privacyPolicy } from '../content/legal/privacyPolicy'
import { LegalDialog } from './LegalDialog'

function Harness() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir política
      </button>
      {open && <LegalDialog document={privacyPolicy} onClose={() => setOpen(false)} />}
    </>
  )
}

describe('LegalDialog', () => {
  it('PV-09 / PV-11: abre con el título y la versión, y el foco queda en el título', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Abrir política' }))

    const dialog = screen.getByRole('dialog', { name: 'Política de Privacidad' })
    expect(within(dialog).getByText(`Versión ${privacyPolicy.version}`)).toBeInTheDocument()
    expect(within(dialog).getByRole('heading', { name: 'Política de Privacidad' })).toHaveFocus()
  })

  it('PV-10: Escape cierra y el foco vuelve al botón que lo abrió', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const opener = screen.getByRole('button', { name: 'Abrir política' })
    await user.click(opener)

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('PV-10: el botón Cerrar cierra y devuelve el foco', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const opener = screen.getByRole('button', { name: 'Abrir política' })
    await user.click(opener)

    await user.click(screen.getByRole('button', { name: 'Cerrar' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('PV-12: un ítem del índice desplaza a su sección', async () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Abrir política' }))

    await user.click(screen.getByRole('link', { name: /7\. Tus derechos/ }))

    expect(scrollIntoView).toHaveBeenCalled()
    expect(scrollIntoView.mock.contexts[0]).toHaveAttribute('id', 'privacy-derechos')
  })
})
