import { useState } from 'react'
import { privacyPolicy } from '../content/legal/privacyPolicy'
import { termsAndConditions } from '../content/legal/termsAndConditions'
import type { LegalDocument } from '../content/legal/types'
import type { ConsentErrors, ConsentState } from '../domain/consent'
import { PATHS } from '../ui/router'
import { LegalDialog } from './LegalDialog'
import { CONSENT_FIELD_IDS } from './types'

interface ConsentFieldsProps {
  consent: ConsentState
  errors: ConsentErrors
  onChange: (consent: ConsentState) => void
}

const linkButton =
  'inline rounded font-bold text-brand underline underline-offset-4 hover:text-brand-dark ' +
  'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand'

const checkboxClass =
  'mt-1 size-6 shrink-0 accent-brand focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand'

export function ConsentFields({ consent, errors, onChange }: ConsentFieldsProps) {
  const [openDocument, setOpenDocument] = useState<LegalDocument | null>(null)

  function Row({
    field,
    children,
    extra,
  }: {
    field: keyof ConsentState
    children: React.ReactNode
    extra?: React.ReactNode
  }) {
    const id = CONSENT_FIELD_IDS[field]
    const error = errors[field]
    const describedBy = [extra ? `${id}-extra` : undefined, error ? `${id}-error` : undefined].filter(Boolean).join(' ')
    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex items-start gap-3">
          <input
            id={id}
            type="checkbox"
            className={checkboxClass}
            checked={consent[field]}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy || undefined}
            onChange={(e) => onChange({ ...consent, [field]: e.target.checked })}
          />
          <label htmlFor={id} className="min-w-0">
            {children}
          </label>
        </div>
        {extra && (
          <div id={`${id}-extra`} className="pl-9 text-sm text-muted">
            {extra}
          </div>
        )}
        {error && (
          <p id={`${id}-error`} className="pl-9 text-sm font-bold text-error">
            {error}
          </p>
        )}
      </div>
    )
  }

  const newTabLink = (href: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className={linkButton + ' ml-1 font-normal'}>
      Abrir en una página nueva
    </a>
  )

  return (
    <fieldset className="flex flex-col gap-5 border-t border-line pt-6">
      <legend className="font-display text-lg font-bold">Antes de finalizar</legend>

      {Row({
        field: 'acceptedPrivacy',
        children: (
          <>
            Leí y acepto la{' '}
            <button type="button" className={linkButton} onClick={() => setOpenDocument(privacyPolicy)}>
              Política de Privacidad
            </button>
            .
          </>
        ),
        extra: (
          <>
            Declaro que cuento con la autorización de las personas que estoy inscribiendo, y que soy madre, padre,
            tutor o cuidador legal de los menores de edad del registro. {newTabLink(PATHS.privacy)}
          </>
        ),
      })}

      {Row({
        field: 'acceptedTerms',
        children: (
          <>
            Leí y acepto los{' '}
            <button type="button" className={linkButton} onClick={() => setOpenDocument(termsAndConditions)}>
              Términos y Condiciones
            </button>
            .
          </>
        ),
        extra: newTabLink(PATHS.terms),
      })}

      {Row({
        field: 'acceptedImages',
        children: (
          <>
            Autorizo que se tomen y publiquen fotografías y videos del paseo en los que aparezcan yo y las personas
            que inscribo.
          </>
        ),
        extra: 'Puedes pedir que se retire una imagen escribiendo al correo de contacto (sección 9 de los Términos).',
      })}

      {openDocument && <LegalDialog document={openDocument} onClose={() => setOpenDocument(null)} />}
    </fieldset>
  )
}
