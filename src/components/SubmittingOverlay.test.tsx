import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SubmittingOverlay } from './SubmittingOverlay'

afterEach(() => {
  vi.useRealTimers()
})

describe('SubmittingOverlay', () => {
  it('muestra un diálogo modal con el mensaje de envío', () => {
    render(<SubmittingOverlay retrying={false} />)

    const dialog = screen.getByRole('dialog', { name: 'Enviando tu inscripción…' })
    expect(dialog).toHaveAttribute('open')
    expect(dialog).toHaveAccessibleDescription(/No cierres ni recargues esta página/)
  })

  it('U-38: Escape (evento cancel) no cierra el diálogo', () => {
    render(<SubmittingOverlay retrying={false} />)
    const dialog = screen.getByRole('dialog')

    const cancel = new Event('cancel', { cancelable: true })
    fireEvent(dialog, cancel)

    expect(cancel.defaultPrevented).toBe(true)
    expect(dialog).toHaveAttribute('open')
  })

  it('si el navegador lo cierra igual, lo vuelve a abrir', () => {
    render(<SubmittingOverlay retrying={false} />)
    const dialog = screen.getByRole('dialog') as HTMLDialogElement

    act(() => {
      dialog.close()
      fireEvent(dialog, new Event('close'))
    })

    expect(dialog).toHaveAttribute('open')
  })

  it('U-39: a los 10 s avisa que revisar el comprobante puede tardar hasta 2 minutos', () => {
    vi.useFakeTimers()
    render(<SubmittingOverlay retrying={false} />)
    expect(screen.queryByText('Revisar tu comprobante puede tardar hasta 2 minutos.')).not.toBeInTheDocument()

    act(() => vi.advanceTimersByTime(10_000))

    expect(screen.getByText('Revisar tu comprobante puede tardar hasta 2 minutos.')).toBeInTheDocument()
  })

  it('durante el reintento cambia el título', () => {
    render(<SubmittingOverlay retrying />)
    expect(screen.getByRole('dialog', { name: 'Reintentando el envío…' })).toBeInTheDocument()
  })
})
