import { useEffect, useRef } from 'react'
import type { LegalDocument } from '../content/legal/types'
import { secondaryButton } from '../ui/styles'
import { LegalDocumentView } from './LegalDocumentView'

interface LegalDialogProps {
  document: LegalDocument
  onClose: () => void
}

/** Modal nativo con el documento. Se monta solo mientras está abierto. */
export function LegalDialog({ document: doc, onClose }: LegalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = `legal-dialog-title-${doc.id}`

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const opener = window.document.activeElement as HTMLElement | null
    const previousOverflow = window.document.body.style.overflow

    if (!dialog.open) dialog.showModal()
    window.document.body.style.overflow = 'hidden'
    window.document.getElementById(titleId)?.focus()

    return () => {
      window.document.body.style.overflow = previousOverflow
      if (dialog.open) dialog.close()
      opener?.focus()
    }
  }, [titleId])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="m-auto max-h-[90svh] w-[min(44rem,calc(100%-2rem))] overflow-y-auto rounded-2xl bg-white p-5 text-ink backdrop:bg-ink/60 sm:p-8"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          onClose()
        }
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <LegalDocumentView document={doc} headingAs="h2" titleId={titleId} />
      <div className="mt-8 flex justify-end border-t border-line pt-5">
        <button type="button" className={secondaryButton} onClick={onClose}>
          Cerrar
        </button>
      </div>
    </dialog>
  )
}
