import type { LegalDocument } from '../content/legal/types'
import { sectionDomId } from './types'

interface LegalDocumentViewProps {
  document: LegalDocument
  /** Nivel del título: `h1` en la página, `h2` dentro del diálogo. */
  headingAs?: 'h1' | 'h2'
  titleId?: string
}

export function LegalDocumentView({ document: doc, headingAs: Heading = 'h1', titleId }: LegalDocumentViewProps) {
  return (
    <article className="flex flex-col gap-8">
      <header>
        <Heading
          id={titleId}
          tabIndex={-1}
          className="font-display text-3xl font-bold tracking-tight text-balance focus:outline-none sm:text-4xl"
        >
          {doc.title}
        </Heading>
        <p className="mt-2 text-sm text-muted">Versión {doc.version}</p>
      </header>

      <nav aria-label="Contenido del documento">
        <ul className="flex flex-col gap-1 border-y border-line py-3">
          {doc.sections.map((section) => (
            <li key={section.id}>
              <a
                href={`#${sectionDomId(doc, section.id)}`}
                className="inline-flex min-h-11 items-center rounded font-bold text-brand underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand"
                onClick={(event) => {
                  event.preventDefault()
                  window.document.getElementById(sectionDomId(doc, section.id))?.scrollIntoView?.({ block: 'start' })
                }}
              >
                {section.heading}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {doc.sections.map((section) => (
        <section key={section.id} id={sectionDomId(doc, section.id)} className="scroll-mt-6">
          <h2 className="font-display text-xl font-bold">{section.heading}</h2>
          <div className="mt-2 flex flex-col gap-3">
            {section.paragraphs.map((text) => (
              <p key={text}>{text}</p>
            ))}
            {section.items && (
              <ul className="flex list-disc flex-col gap-2 pl-6">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ))}
    </article>
  )
}
