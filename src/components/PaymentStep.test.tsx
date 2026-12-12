import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { bankAccount } from '../content/legal/organization'
import type { ConsentState } from '../domain/consent'
import { makeParticipant } from '../domain/testUtils'
import type { PaymentData } from '../domain/types'
import { MAX_VOUCHER_BYTES } from '../domain/voucher'
import { PaymentStep } from './PaymentStep'

const ACCEPTED: ConsentState = { acceptedTerms: true, acceptedPrivacy: true, acceptedImages: true }

function Harness({ onSubmit, consent = ACCEPTED }: { onSubmit: () => void; consent?: ConsentState }) {
  const [payment, setPayment] = useState<PaymentData>({ depositMadeBy: 'María', voucher: null })
  const [accepted, setAccepted] = useState(consent)
  return (
    <PaymentStep
      participants={[makeParticipant()]}
      paymentData={payment}
      onChange={setPayment}
      consent={accepted}
      onConsentChange={setAccepted}
      onBack={() => {}}
      onSubmit={onSubmit}
      status="idle"
    />
  )
}

function image(bytes: number, name: string, type: string) {
  return new File([new Uint8Array(bytes)], name, { type })
}

describe('PaymentStep', () => {
  it('U-23: muestra los datos de la cuenta para transferir y el monto', () => {
    render(<Harness onSubmit={() => {}} />)

    const details = screen.getByRole('region', { name: 'Datos para la transferencia' })
    for (const value of [bankAccount.bankName, bankAccount.accountType, bankAccount.accountNumber, bankAccount.holderName, bankAccount.holderRut, bankAccount.email]) {
      expect(details).toHaveTextContent(value)
    }
    expect(details).toHaveTextContent('$9.000')
  })

  it('U-12: un .pdf muestra error de tipo y no permite finalizar', async () => {
    const onSubmit = vi.fn()
    const user = userEvent.setup({ applyAccept: false })
    render(<Harness onSubmit={onSubmit} />)

    await user.upload(screen.getByLabelText('Comprobante de pago'), image(10, 'v.pdf', 'application/pdf'))
    expect(screen.getByText('El comprobante debe ser una imagen PNG o JPG')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Finalizar inscripción' }))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('U-13: una imagen de más de 5 MB muestra error de tamaño y no permite finalizar', async () => {
    const onSubmit = vi.fn()
    const user = userEvent.setup()
    render(<Harness onSubmit={onSubmit} />)

    await user.upload(screen.getByLabelText('Comprobante de pago'), image(MAX_VOUCHER_BYTES + 1, 'v.png', 'image/png'))
    expect(screen.getByText('El comprobante no puede pesar más de 5 MB')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Finalizar inscripción' }))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('sin comprobante ni depositante muestra ambos errores', async () => {
    const onSubmit = vi.fn()
    const user = userEvent.setup()
    render(<Harness onSubmit={onSubmit} />)

    await user.clear(screen.getByLabelText('Nombre de quien hizo la transferencia'))
    await user.click(screen.getByRole('button', { name: 'Finalizar inscripción' }))

    expect(screen.getByText('Ingresa el nombre de quien hizo la transferencia')).toBeInTheDocument()
    expect(screen.getByText('Adjunta el comprobante de pago')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('con datos válidos llama a onSubmit', async () => {
    const onSubmit = vi.fn()
    const user = userEvent.setup()
    render(<Harness onSubmit={onSubmit} />)

    await user.upload(screen.getByLabelText('Comprobante de pago'), image(10, 'v.jpg', 'image/jpeg'))
    await user.click(screen.getByRole('button', { name: 'Finalizar inscripción' }))
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('muestra el desglose por participante', () => {
    render(<Harness onSubmit={() => {}} />)
    expect(screen.getByText('María Pérez')).toBeInTheDocument()
    expect(screen.getByText('35 años')).toBeInTheDocument()
  })

  describe('consentimiento', () => {
    const NONE: ConsentState = { acceptedTerms: false, acceptedPrivacy: false, acceptedImages: false }

    it('PV-15: sin casillas muestra los errores, no envía y enfoca la primera casilla con error', async () => {
      const onSubmit = vi.fn()
      const user = userEvent.setup()
      render(<Harness onSubmit={onSubmit} consent={NONE} />)
      await user.upload(screen.getByLabelText('Comprobante de pago'), image(10, 'v.jpg', 'image/jpeg'))

      await user.click(screen.getByRole('button', { name: 'Finalizar inscripción' }))

      expect(screen.getByText('Debes aceptar la Política de Privacidad para continuar')).toBeInTheDocument()
      expect(screen.getByText('Debes aceptar los Términos y Condiciones para continuar')).toBeInTheDocument()
      expect(screen.getByText('Debes autorizar el uso de fotografías y videos para continuar')).toBeInTheDocument()
      expect(onSubmit).not.toHaveBeenCalled()
      expect(screen.getByRole('checkbox', { name: /Política de Privacidad/ })).toHaveFocus()
    })

    it('PV-16: con solo la privacidad marcada, el error es de los términos y no envía', async () => {
      const onSubmit = vi.fn()
      const user = userEvent.setup()
      render(<Harness onSubmit={onSubmit} consent={{ ...NONE, acceptedPrivacy: true, acceptedImages: true }} />)
      await user.upload(screen.getByLabelText('Comprobante de pago'), image(10, 'v.jpg', 'image/jpeg'))

      await user.click(screen.getByRole('button', { name: 'Finalizar inscripción' }))

      expect(screen.getByText('Debes aceptar los Términos y Condiciones para continuar')).toBeInTheDocument()
      expect(screen.queryByText('Debes aceptar la Política de Privacidad para continuar')).not.toBeInTheDocument()
      expect(onSubmit).not.toHaveBeenCalled()
      expect(screen.getByRole('checkbox', { name: /Términos y Condiciones/ })).toHaveFocus()
    })

    it('PV-17: con todo marcado se envía', async () => {
      const onSubmit = vi.fn()
      const user = userEvent.setup()
      render(<Harness onSubmit={onSubmit} consent={NONE} />)
      await user.upload(screen.getByLabelText('Comprobante de pago'), image(10, 'v.jpg', 'image/jpeg'))
      for (const box of screen.getAllByRole('checkbox')) await user.click(box)

      await user.click(screen.getByRole('button', { name: 'Finalizar inscripción' }))

      expect(onSubmit).toHaveBeenCalledTimes(1)
    })

    it('PV-13: abrir y cerrar un documento conserva lo escrito', async () => {
      const user = userEvent.setup()
      render(<Harness onSubmit={() => {}} />)
      await user.type(screen.getByLabelText('Nombre de quien hizo la transferencia'), ' Pérez')

      await user.click(screen.getByRole('button', { name: 'Política de Privacidad' }))
      await user.click(screen.getByRole('button', { name: 'Cerrar' }))

      expect(screen.getByLabelText('Nombre de quien hizo la transferencia')).toHaveValue('María Pérez')
    })

    it('PV-19: al entrar ningún campo tiene el foco', () => {
      render(<Harness onSubmit={() => {}} consent={NONE} />)
      expect(document.body).toHaveFocus()
    })
  })
})
