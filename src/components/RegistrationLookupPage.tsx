import { useEffect, useState } from 'react'
import {
  formatRegistrationDate,
  groupPaymentStatus,
  isRegistrationId,
  type RegisteredPerson,
} from '../domain/registrationLookup'
import { fetchRegistration } from '../infra/registrationLookup'
import { PATHS, navigate } from '../ui/router'
import { primaryButton } from '../ui/styles'

type State =
  | { status: 'loading' }
  | { status: 'not_found' }
  | { status: 'error' }
  | { status: 'found'; people: RegisteredPerson[] }

const linkClass =
  'inline-flex min-h-11 items-center rounded font-bold text-brand underline-offset-4 hover:underline ' +
  'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand'

function HomeLink() {
  return (
    <a
      href={PATHS.home}
      className={linkClass}
      onClick={(event) => {
        event.preventDefault()
        navigate(PATHS.home)
      }}
    >
      Ir al registro
    </a>
  )
}

/** Spinner y tarjetas esqueleto con la forma del resultado; el texto queda para lectores de pantalla. */
function LoadingState() {
  return (
    <div className="mt-6">
      <div role="status" className="flex items-center gap-3 text-muted">
        <div
          aria-hidden="true"
          className="size-6 shrink-0 rounded-full border-3 border-brand/20 border-t-brand motion-safe:animate-spin"
        />
        <p>Cargando inscripción…</p>
      </div>
      <div aria-hidden="true" className="mt-6 flex flex-col gap-3 motion-safe:animate-pulse">
        <div className="h-9 w-44 rounded-full bg-line" />
        <div className="h-5 w-64 max-w-full rounded bg-line" />
        <div className="mt-5 flex flex-col gap-3">
          {[0, 1].map((i) => (
            <div key={i} className="rounded-2xl border border-line bg-white p-5">
              <div className="h-6 w-48 max-w-full rounded bg-line" />
              <div className="mt-3 h-4 w-72 max-w-full rounded bg-mist" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function PaymentBadge({ people }: { people: RegisteredPerson[] }) {
  const confirmed = groupPaymentStatus(people) === 'confirmed'
  return (
    <p
      className={
        'inline-flex self-start rounded-full px-4 py-1.5 font-bold ' +
        (confirmed ? 'bg-brand text-white' : 'border-2 border-ocean bg-white text-ocean')
      }
    >
      {confirmed ? 'Pago confirmado' : 'Pago en revisión'}
    </p>
  )
}

function PersonCard({ person }: { person: RegisteredPerson }) {
  return (
    <li className="rounded-2xl border border-line bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-display text-lg font-bold text-ink">{person.fullName}</p>
        {person.isPrincipal && (
          <span className="rounded-full bg-lagoon px-3 py-0.5 text-sm font-bold text-ink">Contacto principal</span>
        )}
      </div>
      <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-muted">
        <dt className="sr-only">RUT</dt>
        <dd>RUT {person.rutMasked}</dd>
        {person.age !== null && (
          <>
            <dt className="sr-only">Edad</dt>
            <dd>{person.age} años</dd>
          </>
        )}
        <dt className="sr-only">Transporte</dt>
        <dd>Bus: {person.needsTransport ? 'Sí' : 'No'}</dd>
        <dt className="sr-only">Asistencia</dt>
        <dd className={person.checkedIn ? 'font-bold text-brand' : undefined}>
          {person.checkedIn ? 'Ya ingresó' : 'Sin ingreso'}
        </dd>
      </dl>
    </li>
  )
}

function RegistrationDetails({ people }: { people: RegisteredPerson[] }) {
  const principal = people.find((p) => p.isPrincipal)
  const registeredAt = (principal ?? people[0]).registeredAt
  return (
    <>
      <div className="mt-6 flex flex-col gap-3">
        <PaymentBadge people={people} />
        {registeredAt && (
          <p className="text-muted">
            Inscrito el <span className="font-display">{formatRegistrationDate(registeredAt)}</span>
          </p>
        )}
        {principal && (
          <p className="text-ink">
            Contacto principal: {principal.fullName}
            {principal.phone && (
              <>
                {' · '}
                <a
                  href={`tel:${principal.phone.replace(/\s/g, '')}`}
                  className="font-display font-bold text-brand underline underline-offset-4"
                >
                  {principal.phone}
                </a>
              </>
            )}
          </p>
        )}
      </div>
      <ul aria-label="Personas inscritas" className="mt-8 flex flex-col gap-3">
        {people.map((person, index) => (
          <PersonCard key={`${person.rutMasked}-${index}`} person={person} />
        ))}
      </ul>
    </>
  )
}

export function RegistrationLookupPage({ registrationId }: { registrationId: string }) {
  const validId = isRegistrationId(registrationId)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<State>(validId ? { status: 'loading' } : { status: 'not_found' })

  useEffect(() => {
    const previous = window.document.title
    window.document.title = 'Tu inscripción · Paseo Iglesia ACyM La Florida'
    window.scrollTo?.(0, 0)
    return () => {
      window.document.title = previous
    }
  }, [])

  useEffect(() => {
    if (!validId) return
    let cancelled = false
    fetchRegistration(registrationId).then((result) => {
      if (cancelled) return
      setState(result.kind === 'found' ? { status: 'found', people: result.people } : { status: result.kind })
    })
    return () => {
      cancelled = true
    }
  }, [registrationId, validId, attempt])

  return (
    <main className="max-w-3xl" aria-busy={state.status === 'loading'}>
      <div className="flex items-center gap-4">
        <img src="/logo.png" alt="" width={320} height={311} className="size-14 shrink-0 object-contain sm:size-16" />
        <h1 className="font-display text-3xl font-bold tracking-tight text-balance sm:text-4xl">
          Tu inscripción al paseo
        </h1>
      </div>

      {state.status === 'loading' && <LoadingState />}

      {state.status === 'not_found' && (
        <div className="mt-6 flex flex-col items-start gap-3">
          <p className="text-lg text-ink">No encontramos esta inscripción. Revisa que el enlace o QR esté completo.</p>
          <HomeLink />
        </div>
      )}

      {state.status === 'error' && (
        <div className="mt-6 flex flex-col items-start gap-4">
          <p role="alert" className="text-lg font-bold text-error">
            No pudimos cargar la inscripción.
          </p>
          <button
            type="button"
            className={primaryButton}
            onClick={() => {
              setState({ status: 'loading' })
              setAttempt((n) => n + 1)
            }}
          >
            Reintentar
          </button>
        </div>
      )}

      {state.status === 'found' && (
        <>
          <RegistrationDetails people={state.people} />
          <div className="mt-8">
            <HomeLink />
          </div>
        </>
      )}
    </main>
  )
}
