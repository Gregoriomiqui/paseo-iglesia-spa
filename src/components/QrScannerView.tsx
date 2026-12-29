import { useEffect, useRef, useState } from 'react'
import { parseScannedCode, type ScanMode, type SearchTarget } from '../domain/adminSearch'
import { startQrScanner, type ScannerHandle } from '../infra/qrScanner'
import { secondaryButton } from '../ui/styles'

const COPY = {
  receipt: {
    help: 'Pon el código QR del comprobante dentro del marco azul.',
    wrong: 'Ese código no es un comprobante de inscripción.',
  },
  idCard: { help: 'Pon el código QR del carnet dentro del marco azul.', wrong: 'Ese código no es un carnet.' },
} as const

const NO_CAMERA = 'No pudimos usar la cámara. Revisa el permiso o escribe el RUT o el ID.'

interface QrScannerViewProps {
  mode: ScanMode
  onTarget: (target: SearchTarget) => void
  onCancel: () => void
}

/** Cámara abierta hasta leer un código del modo pedido (SPEC-010 §5.3). */
export function QrScannerView({ mode, onTarget, onCancel }: QrScannerViewProps) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  // En un ref para que un callback nuevo no reinicie la cámara.
  const onTargetRef = useRef(onTarget)
  useEffect(() => {
    onTargetRef.current = onTarget
  })

  useEffect(() => {
    let handle: ScannerHandle | null = null
    let done = false
    const onCode = (text: string) => {
      if (done) return
      const target = parseScannedCode(text, mode)
      if (!target) {
        setError(COPY[mode].wrong)
        return
      }
      done = true
      handle?.stop()
      handle = null
      onTargetRef.current(target)
    }
    startQrScanner(video.current!, onCode, () => done).then((started) => {
      if (done) started?.stop()
      else if (!started) setError(NO_CAMERA)
      else handle = started
    })
    return () => {
      done = true
      handle?.stop()
      handle = null
    }
  }, [mode])

  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-ink">{COPY[mode].help}</p>
      <div className="relative w-full max-w-sm">
        <video ref={video} muted playsInline className="aspect-square w-full rounded-2xl bg-ink object-cover" />
        {/* Guía para centrar el código; el escáner lee el cuadrado completo. */}
        <div
          data-testid="scan-frame"
          aria-hidden="true"
          className="pointer-events-none absolute inset-[15%] rounded-2xl border-4 border-ocean"
        />
      </div>
      {error && (
        <p role="alert" className="font-bold text-error">
          {error}
        </p>
      )}
      <button type="button" className={secondaryButton} onClick={onCancel}>
        Cancelar
      </button>
    </div>
  )
}
