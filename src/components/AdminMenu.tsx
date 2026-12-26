import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { groupPaymentStatus, isRegistrationId, type RegisteredPerson } from '../domain/registrationLookup'
import { validateRut } from '../domain/rut'
import { approveVoucher, resendReceipt } from '../infra/adminActions'
import { fetchRegistration } from '../infra/registrationLookup'
import { inputClass, primaryButton, secondaryButton } from '../ui/styles'
import { Field } from './Field'

type SignOut = (options?: { expired?: boolean }) => void
type Message = { tone: 'status' | 'alert'; text: string }

function ResultMessage({ message }: { message: Message | null }) {
  if (!message) return null
  return message.tone === 'status' ? (
    <p role="status" className="font-bold text-brand">
      {message.text}
    </p>
  ) : (
    <p role="alert" className="font-bold text-error">
      {message.text}
    </p>
  )
}

function Card({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-2xl border border-line bg-white p-5 sm:p-6">
      <h2 id={id} className="font-display text-xl font-bold text-ink">
        {title}
      </h2>
      <div className="mt-4 flex flex-col gap-4">{children}</div>
    </section>
  )
}

type ApproveStep =
  | { kind: 'input' }
  | { kind: 'searching' }
  | { kind: 'lookup_error' }
  | { kind: 'confirm'; people: RegisteredPerson[] }

function groupSummary(people: RegisteredPerson[]): string {
  const name = (people.find((p) => p.isPrincipal) ?? people[0]).fullName
  return `Grupo de ${name} · ${people.length} ${people.length === 1 ? 'persona' : 'personas'}`
}

function ApproveVoucherCard({ onSignOut }: { onSignOut: SignOut }) {
  const [id, setId] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [step, setStep] = useState<ApproveStep>({ kind: 'input' })
  const [message, setMessage] = useState<Message | null>(null)
  const [approving, setApproving] = useState(false)
  const inFlight = useRef(false)

  async function lookUp(registrationId: string) {
    setMessage(null)
    setStep({ kind: 'searching' })
    const result = await fetchRegistration(registrationId)
    if (result.kind === 'found') {
      setStep({ kind: 'confirm', people: result.people })
    } else if (result.kind === 'not_found') {
      setStep({ kind: 'input' })
      setMessage({ tone: 'alert', text: 'No encontramos esta inscripción.' })
    } else {
      setStep({ kind: 'lookup_error' })
    }
  }

  function handleSearch(event: FormEvent) {
    event.preventDefault()
    const trimmed = id.trim()
    if (!isRegistrationId(trimmed)) {
      setFieldError('El ID de registro no es válido')
      return
    }
    setFieldError(undefined)
    setId(trimmed)
    void lookUp(trimmed)
  }

  async function handleApprove() {
    if (inFlight.current) return
    inFlight.current = true
    setApproving(true)
    setMessage(null)
    const result = await approveVoucher(id)
    inFlight.current = false
    setApproving(false)
    if (result.kind === 'unauthorized') {
      onSignOut({ expired: true })
    } else if (result.kind === 'ok') {
      setId('')
      setStep({ kind: 'input' })
      setMessage({ tone: 'status', text: 'Pago aprobado. Make enviará el comprobante al grupo.' })
    } else {
      setMessage({
        tone: 'alert',
        text: result.kind === 'not_found' ? 'Make no encontró esta inscripción.' : 'No pudimos aprobar el pago. Intenta de nuevo.',
      })
    }
  }

  if (step.kind === 'confirm') {
    const confirmed = groupPaymentStatus(step.people) === 'confirmed'
    return (
      <Card id="approve-title" title="Validar voucher manualmente">
        <p className="font-display text-lg font-bold text-ink">{groupSummary(step.people)}</p>
        <p className="text-muted">
          ID <span className="font-display break-all">{id}</span>
        </p>
        <p className={confirmed ? 'font-bold text-brand' : 'font-bold text-ocean'}>
          {confirmed ? 'Pago confirmado' : 'Pago en revisión'}
        </p>
        {confirmed && (
          <p className="rounded-lg border-2 border-ocean px-4 py-3 text-ocean">
            El pago de este grupo ya figura como confirmado.
          </p>
        )}
        <ResultMessage message={message} />
        <div className="flex flex-wrap gap-3">
          <button type="button" className={primaryButton} disabled={approving} onClick={handleApprove}>
            {approving ? 'Aprobando…' : 'Aprobar pago'}
          </button>
          <button
            type="button"
            className={secondaryButton}
            disabled={approving}
            onClick={() => {
              setMessage(null)
              setStep({ kind: 'input' })
            }}
          >
            Cancelar
          </button>
        </div>
      </Card>
    )
  }

  const searching = step.kind === 'searching'
  return (
    <Card id="approve-title" title="Validar voucher manualmente">
      <form noValidate onSubmit={handleSearch} className="flex flex-col gap-4">
        <Field id="approve-id" label="ID de registro" error={fieldError}>
          {(a11y) => (
            <input
              {...a11y}
              type="text"
              autoComplete="off"
              spellCheck={false}
              className={inputClass}
              value={id}
              onChange={(e) => setId(e.target.value)}
            />
          )}
        </Field>
        {step.kind === 'lookup_error' ? (
          <div className="flex flex-col items-start gap-3">
            <p role="alert" className="font-bold text-error">
              No pudimos cargar la inscripción.
            </p>
            <button type="button" className={secondaryButton} onClick={() => void lookUp(id.trim())}>
              Reintentar
            </button>
          </div>
        ) : (
          <ResultMessage message={message} />
        )}
        <button type="submit" className={`${primaryButton} self-start`} disabled={searching}>
          {searching ? 'Buscando…' : 'Buscar inscripción'}
        </button>
      </form>
    </Card>
  )
}

const RESEND_FAILURES = {
  not_found: 'No encontramos una inscripción con ese RUT.',
  error: 'No pudimos reenviar el comprobante. Intenta de nuevo.',
} as const

function ResendReceiptCard({ onSignOut }: { onSignOut: SignOut }) {
  const [rut, setRut] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [message, setMessage] = useState<Message | null>(null)
  const [sending, setSending] = useState(false)
  const inFlight = useRef(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current) return
    if (!validateRut(rut)) {
      setFieldError('El RUT no es válido')
      return
    }
    setFieldError(undefined)
    setMessage(null)
    inFlight.current = true
    setSending(true)
    const result = await resendReceipt(rut)
    inFlight.current = false
    setSending(false)
    if (result.kind === 'unauthorized') {
      onSignOut({ expired: true })
    } else if (result.kind === 'ok') {
      setRut('')
      setMessage({ tone: 'status', text: 'Comprobante reenviado.' })
    } else {
      setMessage({ tone: 'alert', text: RESEND_FAILURES[result.kind] })
    }
  }

  return (
    <Card id="resend-title" title="Reenviar comprobante">
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field id="resend-rut" label="RUT" hint="De cualquier persona del grupo. Ej.: 12.345.678-5" error={fieldError}>
          {(a11y) => (
            <input
              {...a11y}
              type="text"
              autoComplete="off"
              className={inputClass}
              value={rut}
              onChange={(e) => setRut(e.target.value)}
            />
          )}
        </Field>
        <ResultMessage message={message} />
        <button type="submit" className={`${primaryButton} self-start`} disabled={sending}>
          {sending ? 'Reenviando…' : 'Reenviar comprobante'}
        </button>
      </form>
    </Card>
  )
}

/** Menú de administración (SPEC-008 §6.4): dos tarjetas independientes. No auto-enfoca campos. */
export function AdminMenu({ email, onSignOut }: { email: string; onSignOut: SignOut }) {
  return (
    <div className="mt-6 flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="break-all text-muted">Sesión iniciada como {email}</p>
        <button type="button" className={secondaryButton} onClick={() => onSignOut()}>
          Cerrar sesión
        </button>
      </div>
      <ApproveVoucherCard onSignOut={onSignOut} />
      <ResendReceiptCard onSignOut={onSignOut} />
    </div>
  )
}
