import { PATHS, navigate } from '../ui/router'

const linkClass =
  'inline-flex min-h-11 items-center rounded font-bold text-muted underline underline-offset-4 hover:text-ink ' +
  'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand'

interface SiteFooterProps {
  /** En el formulario se abre otra pestaña para no perder lo que el usuario escribió. */
  openInNewTab?: boolean
}

export function SiteFooter({ openInNewTab = false }: SiteFooterProps) {
  const links = [
    { href: PATHS.privacy, label: 'Política de Privacidad' },
    { href: PATHS.terms, label: 'Términos y Condiciones' },
  ]

  return (
    <footer className="mt-16 border-t border-line pt-6">
      <nav aria-label="Información legal" className="flex flex-wrap gap-x-6 gap-y-1">
        {links.map(({ href, label }) =>
          openInNewTab ? (
            <a key={href} href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
              {label}
            </a>
          ) : (
            <a
              key={href}
              href={href}
              className={linkClass}
              onClick={(event) => {
                event.preventDefault()
                navigate(href)
              }}
            >
              {label}
            </a>
          ),
        )}
      </nav>
    </footer>
  )
}
