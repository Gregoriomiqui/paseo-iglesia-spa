export type ScannerHandle = { stop: () => void }

const MAX_SCAN_SIZE = 1024

/**
 * El cuadrado central completo, que es lo que muestra la vista previa. La librería por defecto
 * analiza solo 2/3 reducidos a 400 px, y ahí un QR denso o lejano no se lee.
 */
function scanRegion({ videoWidth, videoHeight }: HTMLVideoElement) {
  const side = Math.min(videoWidth, videoHeight)
  const scaled = Math.min(side, MAX_SCAN_SIZE)
  return {
    x: Math.round((videoWidth - side) / 2),
    y: Math.round((videoHeight - side) / 2),
    width: side,
    height: side,
    downScaledWidth: scaled,
    downScaledHeight: scaled,
  }
}

/** Abre la cámara trasera y avisa cada QR leído; `null` si no se puede (SPEC-010 §4.2). Nunca lanza. */
export async function startQrScanner(
  video: HTMLVideoElement,
  onCode: (text: string) => void,
  isCancelled: () => boolean = () => false,
): Promise<ScannerHandle | null> {
  try {
    const { default: QrScanner } = await import('qr-scanner')
    // Si la vista se cerró mientras cargaba, no se pide la cámara.
    if (isCancelled()) return null
    const scanner = new QrScanner(video, (result) => onCode(result.data), {
      preferredCamera: 'environment',
      returnDetailedScanResult: true,
      calculateScanRegion: scanRegion,
    })
    try {
      await scanner.start()
    } catch {
      scanner.destroy()
      return null
    }
    return { stop: () => scanner.destroy() }
  } catch {
    return null
  }
}
