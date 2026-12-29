import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { isRegistrationId } from '../domain/registrationLookup'
import { validateRut } from '../domain/rut'
import { approveVoucher, resendReceipt } from '../infra/adminActions'
import { inputClass, primaryButton, secondaryButton } from '../ui/styles'
import { Card, ResultMessage, type Message } from './AdminCard'
import { CheckInSearch } from './CheckInSearch'
import { ExemptRegistrationCard } from './ExemptRegistrationCard'
import { Field } from './Field'

type SignOut = (options?: { expired?: boolean }) => void
const APPROVE_FAILURES = {
  not_found: 'Make no encontró esta inscripción.',
  error: 'No pudimos aprobar el pago. Intenta de nuevo.',
} as const

/** Aprueba directamente con el ID: no consulta Supabase ni pide confirmación (SPEC-008 §6.4, v1.1). */
function ApproveVoucherCard({ onSignOut }: { onSignOut: SignOut }) {
  const [id, setId] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [message, setMessage] = useState<Message | null>(null)
  const [approving, setApproving] = useState(false)
  const inFlight = useRef(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current) return
    const trimmed = id.trim()
    if (!isRegistrationId(trimmed)) {
      setFieldError('El ID de registro no es válido')
      return
    }
    setFieldError(undefined)
    setMessage(null)
    setId(trimmed)
    inFlight.current = true
    setApproving(true)
    const result = await approveVoucher(trimmed)
    inFlight.current = false
    setApproving(false)
    if (result.kind === 'unauthorized') {
      onSignOut({ expired: true })
    } else if (result.kind === 'ok') {
      setId('')
      setMessage({ tone: 'status', text: 'Pago aprobado. Make enviará el comprobante al grupo.' })
    } else {
      setMessage({ tone: 'alert', text: APPROVE_FAILURES[result.kind] })
    }
  }

  return (
    <Card id="approve-title" title="Validar voucher manualmente">
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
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
        <ResultMessage message={message} />
        <button type="submit" className={`${primaryButton} self-start`} disabled={approving}>
          {approving ? 'Aprobando…' : 'Aprobar pago'}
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

const TABS = [
  { id: 'check-in', label: 'Check-in' },
  { id: 'manage', label: 'Gestión' },
] as const
type TabId = (typeof TABS)[number]['id']

/** Menú de administración (SPEC-008 §6.4, SPEC-010 §5.1): tabs de check-in y de gestión. No auto-enfoca campos. */
export function AdminMenu({ email, onSignOut }: { email: string; onSignOut: SignOut }) {
  const [tab, setTab] = useState<TabId>('check-in')

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const next = tab === 'check-in' ? 'manage' : 'check-in'
    setTab(next)
    document.getElementById(`tab-${next}`)?.focus()
  }

  return (
    <div className="mt-6 flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="break-all text-muted">Sesión iniciada como {email}</p>
        <button type="button" className={secondaryButton} onClick={() => onSignOut()}>
          Cerrar sesión
        </button>
      </div>
      <div role="tablist" aria-label="Secciones" className="grid grid-cols-2 border-b border-line">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            id={`tab-${id}`}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            className={
              'min-h-12 border-b-4 font-bold focus-visible:outline-3 focus-visible:outline-brand ' +
              (tab === id ? 'border-brand text-brand' : 'border-transparent text-muted')
            }
            onClick={() => setTab(id)}
            onKeyDown={handleKeyDown}
          >
            {label}
          </button>
        ))}
      </div>
      <div id="panel-check-in" role="tabpanel" aria-labelledby="tab-check-in" hidden={tab !== 'check-in'}>
        <CheckInSearch active={tab === 'check-in'} onSignOut={onSignOut} />
      </div>
      <div id="panel-manage" role="tabpanel" aria-labelledby="tab-manage" hidden={tab !== 'manage'}>
        <div className="flex flex-col gap-6">
          <ApproveVoucherCard onSignOut={onSignOut} />
          <ResendReceiptCard onSignOut={onSignOut} />
          <ExemptRegistrationCard onSignOut={onSignOut} />
        </div>
      </div>
    </div>
  )
}
