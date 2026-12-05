import { useEffect } from 'react'
import type { LegalDocument } from '../content/legal/types'
import { PATHS, navigate } from '../ui/router'
import { LegalDocumentView } from './LegalDocumentView'

export function LegalPage({ document: doc }: { document: LegalDocument }) {
  useEffect(() => {
    const previous = window.document.title
    window.document.title = `${doc.title} · Paseo Iglesia ACyM La Florida`
    window.scrollTo?.(0, 0)
    return () => {
      window.document.title = previous
    }
  }, [doc.title])

  return (
    <main className="max-w-3xl">
      <a
        href={PATHS.home}
        className="mb-8 inline-flex min-h-11 items-center rounded font-bold text-brand underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand"
        onClick={(event) => {
          event.preventDefault()
          navigate(PATHS.home)
        }}
      >
        Volver al registro
      </a>
      <LegalDocumentView document={doc} />
    </main>
  )
}
