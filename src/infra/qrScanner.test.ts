import { afterEach, describe, expect, it, vi } from 'vitest'
import { startQrScanner } from './qrScanner'

const { start, destroy, ctor } = vi.hoisted(() => ({ start: vi.fn(), destroy: vi.fn(), ctor: vi.fn() }))
vi.mock('qr-scanner', () => ({
  default: class {
    start = start
    destroy = destroy
    constructor(...args: unknown[]) {
      ctor(...args)
    }
  },
}))

afterEach(() => {
  vi.clearAllMocks()
})

describe('startQrScanner', () => {
  it('BU-09: avisa el texto leído y stop libera la cámara', async () => {
    start.mockResolvedValue(undefined)
    const onCode = vi.fn()
    const video = document.createElement('video')

    const handle = await startQrScanner(video, onCode)
    ctor.mock.calls[0][1]({ data: 'hola' })

    expect(ctor.mock.calls[0][0]).toBe(video)
    expect(onCode).toHaveBeenCalledWith('hola')
    handle?.stop()
    expect(destroy).toHaveBeenCalled()
  })

  it('BU-09: analiza todo el cuadrado que muestra la vista previa, hasta 1024 px', async () => {
    start.mockResolvedValue(undefined)
    await startQrScanner(document.createElement('video'), vi.fn())
    const { calculateScanRegion } = ctor.mock.calls[0][2]

    expect(calculateScanRegion({ videoWidth: 1280, videoHeight: 720 })).toEqual({
      x: 280, y: 0, width: 720, height: 720, downScaledWidth: 720, downScaledHeight: 720,
    })
    expect(calculateScanRegion({ videoWidth: 1080, videoHeight: 1920 })).toEqual({
      x: 0, y: 420, width: 1080, height: 1080, downScaledWidth: 1024, downScaledHeight: 1024,
    })
  })

  it('BU-20: cancelado mientras carga la librería no abre la cámara', async () => {
    await expect(startQrScanner(document.createElement('video'), vi.fn(), () => true)).resolves.toBeNull()
    expect(ctor).not.toHaveBeenCalled()
    expect(start).not.toHaveBeenCalled()
  })

  it('BU-09: sin cámara o permiso → null y libera', async () => {
    start.mockRejectedValue('Camera not found.')

    await expect(startQrScanner(document.createElement('video'), vi.fn())).resolves.toBeNull()
    expect(destroy).toHaveBeenCalled()
  })
})
