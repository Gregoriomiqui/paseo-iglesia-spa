import { useEffect, useState } from 'react'
import { isRegistrationId, type RegisteredPerson } from '../domain/registrationLookup'
import { setCheckIn, type CheckInResult } from '../infra/checkIn'
import { fetchRegistration } from '../infra/registrationLookup'
import { PATHS, navigate } from '../ui/router'
import { primaryButton } from '../ui/styles'
import { CheckInPanel } from './CheckInPanel'
import { RegistrationDetails } from './RegistrationDetails'
import { useAdminSession } from './useAdminSession'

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

export function RegistrationLookupPage({ registrationId }: { registrationId: string }) {
  const validId = isRegistrationId(registrationId)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<State>(validId ? { status: 'loading' } : { status: 'not_found' })
  const { session } = useAdminSession()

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

  /** Guarda el ingreso y recarga los datos reales, sin esqueleto: la vista se mantiene hasta que llegan. */
  async function handleSetCheckIn(checked: boolean): Promise<CheckInResult> {
    const result = await setCheckIn(registrationId, checked)
    if (result.kind !== 'ok') return result
    const reloaded = await fetchRegistration(registrationId)
    setState(reloaded.kind === 'found' ? { status: 'found', people: reloaded.people } : { status: reloaded.kind })
    return result
  }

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
          <RegistrationDetails
            people={state.people}
            checkIn={
              session.status === 'admin' && <CheckInPanel people={state.people} onSetCheckIn={handleSetCheckIn} />
            }
          />
          <div className="mt-8">
            <HomeLink />
          </div>
        </>
      )}
    </main>
  )
}
