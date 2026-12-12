import { afterEach, describe, expect, it, vi } from 'vitest'
import { compressVoucher } from './compressVoucher'

function fileOfSize(bytes: number, type = 'image/png', name = 'voucher.png') {
  return new File([new Uint8Array(bytes)], name, { type })
}

/** Simula createImageBitmap y el canvas, que jsdom no implementa. */
function stubCanvas({ width, height, outputBytes }: { width: number; height: number; outputBytes: number }) {
  const drawImage = vi.fn()
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width, height, close: vi.fn() }))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage,
    fillRect: vi.fn(),
    fillStyle: '',
  } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, callback, type) {
    callback(new Blob([new Uint8Array(outputBytes)], { type }))
  })
  return { drawImage }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('compressVoucher', () => {
  it('U-22: deja intacto un archivo de hasta 1 MB', async () => {
    const file = fileOfSize(800 * 1024)
    await expect(compressVoucher(file)).resolves.toBe(file)
  })

  it('U-22: comprime un archivo grande a JPEG con el lado mayor ≤ 2000 px', async () => {
    const { drawImage } = stubCanvas({ width: 4000, height: 3000, outputBytes: 500 * 1024 })
    const file = fileOfSize(4 * 1024 * 1024)

    const result = await compressVoucher(file)

    expect(result).not.toBe(file)
    expect(result.type).toBe('image/jpeg')
    expect(result.name).toBe('voucher.jpg')
    expect(result.size).toBeLessThan(file.size)
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 2000, 1500)
  })

  it('no agranda una imagen pequeña en píxeles', async () => {
    const { drawImage } = stubCanvas({ width: 1200, height: 900, outputBytes: 300 * 1024 })

    await compressVoucher(fileOfSize(2 * 1024 * 1024))

    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1200, 900)
  })

  it('devuelve el original si el resultado no pesa menos', async () => {
    stubCanvas({ width: 4000, height: 3000, outputBytes: 3 * 1024 * 1024 })
    const file = fileOfSize(2 * 1024 * 1024)

    await expect(compressVoucher(file)).resolves.toBe(file)
  })

  it('devuelve el original si no se puede decodificar la imagen', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('decode')))
    const file = fileOfSize(2 * 1024 * 1024)

    await expect(compressVoucher(file)).resolves.toBe(file)
  })
})
