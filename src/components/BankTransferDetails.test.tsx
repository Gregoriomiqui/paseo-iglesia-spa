import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { bankAccount } from '../content/legal/organization'
import { BankTransferDetails } from './BankTransferDetails'

describe('BankTransferDetails', () => {
  it('U-24: copia el número de cuenta solo con dígitos y avisa que se copió', async () => {
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText')
    render(<BankTransferDetails total={13500} />)

    expect(screen.getByText('0240-2264-503')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Copiar número de cuenta' }))

    expect(writeText).toHaveBeenCalledWith('02402264503')
    expect(screen.getByRole('button', { name: 'Copiar número de cuenta' })).toHaveTextContent('Copiado')
    expect(screen.getByRole('status')).toHaveTextContent('Número de cuenta copiado')
  })

  it('U-25: copia el monto sin $ ni puntos', async () => {
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText')
    render(<BankTransferDetails total={13500} />)

    expect(screen.getByText('$13.500')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Copiar monto' }))

    expect(writeText).toHaveBeenCalledWith('13500')
  })

  it('copia el titular, el RUT y el correo tal cual', async () => {
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText')
    render(<BankTransferDetails total={9000} />)

    await user.click(screen.getByRole('button', { name: 'Copiar titular' }))
    await user.click(screen.getByRole('button', { name: 'Copiar RUT' }))
    await user.click(screen.getByRole('button', { name: 'Copiar correo' }))

    expect(writeText.mock.calls.map(([text]) => text)).toEqual([bankAccount.holderName, bankAccount.holderRut, bankAccount.email])
  })

  it('"Copiar todos los datos" copia una línea por dato, con el monto', async () => {
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText')
    render(<BankTransferDetails total={13500} />)

    await user.click(screen.getByRole('button', { name: 'Copiar todos los datos' }))

    expect(writeText).toHaveBeenCalledWith(
      [
        `Titular: ${bankAccount.holderName}`,
        `RUT: ${bankAccount.holderRut}`,
        `Banco: ${bankAccount.bankName}`,
        `Tipo de cuenta: ${bankAccount.accountType}`,
        `Número de cuenta: ${bankAccount.accountNumber}`,
        `Correo: ${bankAccount.email}`,
        'Monto: $13.500',
      ].join('\n'),
    )
  })

  it('U-26: si el portapapeles falla, no se rompe y sugiere copiar a mano', async () => {
    const user = userEvent.setup()
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'))
    render(<BankTransferDetails total={13500} />)

    await user.click(screen.getByRole('button', { name: 'Copiar número de cuenta' }))

    expect(screen.getByRole('status')).toHaveTextContent('Mantén presionado para copiar')
    expect(screen.getByRole('button', { name: 'Copiar número de cuenta' })).toBeInTheDocument()
  })
})
