import { useEffect, useRef, useState } from 'react'
import { SUBMIT_TIMEOUT_MS } from '../infra/submitRegistration'

interface SubmittingOverlayProps {
  /** Durante el reintento automático cambia el título. */
  retrying: boolean
}

/** A partir de cuándo se avisa que el envío puede tardar. */
export const SLOW_SUBMIT_NOTICE_MS = 10_000

/**
 * Capa modal que bloquea toda la pantalla mientras se espera la respuesta de Make (SPEC-005 §3.7).
 * Se abre al montarse con `showModal()`, que deja inerte el resto de la página, y no se puede cerrar.
 */
export function SubmittingOverlay({ retrying }: SubmittingOverlayProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const [slow, setSlow] = useState(false)
  /** true al desmontar: el `close()` de la limpieza no debe reabrir el diálogo. */
  const unmounting = useRef(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    unmounting.current = false // StrictMode monta, desmonta y vuelve a montar
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
    }
    cardRef.current?.focus()
    const timer = setTimeout(() => setSlow(true), SLOW_SUBMIT_NOTICE_MS)
    return () => {
      unmounting.current = true
      clearTimeout(timer)
      if (dialog.open) dialog.close?.()
    }
  }, [])

  /** Si el navegador lo cierra igual (p. ej. dos Escape seguidos en Chrome), se vuelve a abrir. */
  function reopen() {
    const dialog = dialogRef.current
    if (unmounting.current || !dialog?.isConnected || dialog.open) return
    dialog.showModal?.()
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="submitting-title"
      aria-describedby="submitting-description"
      onCancel={(event) => event.preventDefault()}
      onClose={reopen}
      className="m-auto max-w-sm rounded-2xl bg-white p-0 text-ink shadow-xl backdrop:bg-ink/70"
    >
      <div ref={cardRef} tabIndex={-1} className="flex flex-col items-center gap-4 px-6 py-8 text-center outline-none">
        <span
          aria-hidden="true"
          className="size-12 rounded-full border-4 border-brand/20 border-t-brand motion-safe:animate-spin"
        />
        <div aria-live="polite" className="flex flex-col gap-2">
          <h2 id="submitting-title" className="font-display text-xl font-bold">
            {retrying ? 'Reintentando el envío…' : 'Enviando tu inscripción…'}
          </h2>
          <p id="submitting-description">
            No cierres ni recargues esta página.
            {slow && (
              <>
                {' '}
                <span className="block text-sm text-muted">
                  Revisar tu comprobante puede tardar hasta {SUBMIT_TIMEOUT_MS / 60_000} minutos.
                </span>
              </>
            )}
          </p>
        </div>
      </div>
    </dialog>
  )
}
