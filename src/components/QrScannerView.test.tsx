import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QrScannerView } from './QrScannerView'

const { startQrScanner, stop } = vi.hoisted(() => ({ startQrScanner: vi.fn(), stop: vi.fn() }))
vi.mock('../infra/qrScanner', () => ({ startQrScanner }))

const ID = '3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70'
let emit: (text: string) => void

beforeEach(() => {
  startQrScanner.mockImplementation(async (_video: HTMLVideoElement, onCode: (text: string) => void) => {
    emit = onCode
    return { stop }
  })
})

afterEach(() => {
  vi.clearAllMocks()
})

async function renderView() {
  const onTarget = vi.fn()
  const onCancel = vi.fn()
  const view = render(<QrScannerView mode="receipt" onTarget={onTarget} onCancel={onCancel} />)
  await act(async () => {})
  return { ...view, onTarget, onCancel }
}

describe('QrScannerView', () => {
  it('BU-19: avisa un código ajeno y sigue; el primero válido se usa una sola vez', async () => {
    const { onTarget } = await renderView()

    act(() => emit('hola'))
    expect(screen.getByRole('alert')).toHaveTextContent('Ese código no es un comprobante de inscripción.')
    expect(stop).not.toHaveBeenCalled()

    act(() => {
      emit(ID)
      emit(ID)
    })
    expect(onTarget).toHaveBeenCalledTimes(1)
    expect(onTarget).toHaveBeenCalledWith({ kind: 'id', id: ID })
    expect(stop).toHaveBeenCalled()
  })

  it('BU-20: "Cancelar" avisa y desmontar apaga la cámara', async () => {
    const { onCancel, unmount } = await renderView()

    await userEvent.setup().click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onCancel).toHaveBeenCalled()
    unmount()
    expect(stop).toHaveBeenCalled()
  })

  it('BU-20: si la cámara abre después de desmontar, también se apaga', async () => {
    let resolve: (handle: { stop: () => void }) => void = () => {}
    startQrScanner.mockReturnValue(new Promise((r) => (resolve = r)))
    const { unmount } = render(<QrScannerView mode="receipt" onTarget={vi.fn()} onCancel={vi.fn()} />)

    unmount()
    await act(async () => resolve({ stop }))
    expect(stop).toHaveBeenCalled()
  })

  it('BU-20: le dice al escáner que se canceló al desmontar', () => {
    startQrScanner.mockReturnValue(new Promise(() => {}))
    const { unmount } = render(<QrScannerView mode="receipt" onTarget={vi.fn()} onCancel={vi.fn()} />)
    const isCancelled = startQrScanner.mock.calls[0][2] as () => boolean

    expect(isCancelled()).toBe(false)
    unmount()
    expect(isCancelled()).toBe(true)
  })

  it('BU-19: marca en azul dónde poner el QR', async () => {
    await renderView()

    expect(screen.getByTestId('scan-frame')).toHaveClass('border-ocean')
  })

  it('BU-20: sin cámara muestra la alerta', async () => {
    startQrScanner.mockResolvedValue(null)
    await renderView()

    expect(screen.getByRole('alert')).toHaveTextContent(
      'No pudimos usar la cámara. Revisa el permiso o escribe el RUT o el ID.',
    )
  })
})
