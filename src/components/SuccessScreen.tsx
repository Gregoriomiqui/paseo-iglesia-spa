import { organization } from '../content/legal/organization'
import { formatCLP } from '../ui/format'

interface SuccessScreenProps {
  email: string
  participantCount: number
  total: number
}

export function SuccessScreen({ email, participantCount, total }: SuccessScreenProps) {
  const people = participantCount === 1 ? '1 persona' : `${participantCount} personas`

  return (
    <section aria-labelledby="success-title" className="overflow-hidden rounded-2xl bg-white">
      <div className="h-3 bg-ocean" aria-hidden="true" />
      <div className="flex flex-col gap-4 px-5 py-8 sm:px-8">
        <h2 id="success-title" className="font-display text-3xl font-bold">
          Recibimos tu inscripción
        </h2>
        <p className="text-lg">
          Inscribiste a {people} por un total de <span className="font-display font-bold">{formatCLP(total)}</span>.
        </p>
        <p className="text-lg">
          Cuando confirmemos el pago, enviaremos la entrada con el código QR a:
          <strong className="mt-1 block [overflow-wrap:anywhere]">{email}</strong>
        </p>
        <p className="text-muted">Si no la ves en unos días, revisa la carpeta de spam.</p>
        <p className="border-t border-line pt-4">
          Para más información o dudas, escribe a{' '}
          <a
            href={`mailto:${organization.privacyEmail}`}
            className="rounded font-bold text-brand underline underline-offset-4 [overflow-wrap:anywhere] hover:text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {organization.privacyEmail}
          </a>
          .
        </p>
      </div>
    </section>
  )
}
