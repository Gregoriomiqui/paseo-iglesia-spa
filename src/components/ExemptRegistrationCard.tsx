import { useEffect, useRef, useState, type FormEvent } from 'react'
import { buildExemptPayload, validateExemptParticipant } from '../domain/exemptRegistration'
import { createEmptyParticipant, getFullName, MAX_AGE, MAX_NAME_LENGTH } from '../domain/participant'
import { formatPhone, validatePhone } from '../domain/phone'
import { formatRut } from '../domain/rut'
import { BUS_CAPACITY, canRequestTransport, isBusFull, LAP_CHILD_MAX_AGE } from '../domain/transport'
import type { Participant, ParticipantField } from '../domain/types'
import { registerExempt } from '../infra/adminActions'
import { fetchSeatsTaken } from '../infra/transportAvailability'
import { inputClass, primaryButton } from '../ui/styles'
import { Card, ResultMessage, type Message } from './AdminCard'
import { EmailAutocompleteInput } from './EmailAutocompleteInput'
import { Field, RadioGroup } from './Field'
import { SEX_OPTIONS } from './types'

const emptyPerson = () => createEmptyParticipant('exempt', false)
const fieldId = (field: ParticipantField) => `exempt-${field}`

/** Inscripción de una persona eximida de pago (SPEC-009). No auto-enfoca campos. */
export function ExemptRegistrationCard({ onSignOut }: { onSignOut: (options?: { expired?: boolean }) => void }) {
  const [person, setPerson] = useState<Participant>(emptyPerson)
  const [revealErrors, setRevealErrors] = useState(false)
  const [seatsTaken, setSeatsTaken] = useState<number | null>(null)
  const [message, setMessage] = useState<Message | null>(null)
  const [sending, setSending] = useState(false)
  const inFlight = useRef(false)

  // Cupo del bus, una vez al montar; sin conteo no se bloquea nada (SPEC-006, fail-open).
  useEffect(() => {
    let active = true
    fetchSeatsTaken().then((seats) => {
      if (active) setSeatsTaken(seats)
    })
    return () => {
      active = false
    }
  }, [])

  const busFull = isBusFull(seatsTaken)
  const errors = validateExemptParticipant(person, { busFull })
  const errorFor = (field: ParticipantField) => (revealErrors ? errors[field] : undefined)
  const set = <K extends ParticipantField>(field: K, value: Participant[K]) =>
    setPerson((p) => ({ ...p, [field]: value }))

  const transportAllowed = canRequestTransport(person.age, busFull)
  const transportHint = !busFull
    ? undefined
    : transportAllowed
      ? `El bus está lleno: un menor de ${LAP_CHILD_MAX_AGE + 1} años viaja en el asiento de su apoderado.`
      : `El bus de acercamiento ya completó sus ${BUS_CAPACITY} asientos.`

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current) return
    if (Object.keys(errors).length > 0) {
      setRevealErrors(true)
      return
    }
    const payload = buildExemptPayload(person)
    const [entry] = payload.participants
    inFlight.current = true
    setSending(true)
    setMessage(null)
    const result = await registerExempt(payload)
    inFlight.current = false
    setSending(false)
    if (result.kind === 'unauthorized') {
      onSignOut({ expired: true })
    } else if (result.kind === 'ok') {
      setPerson(emptyPerson())
      setRevealErrors(false)
      setMessage({
        tone: 'status',
        text: `${getFullName(person)} quedó inscrito sin pago. Make enviará el comprobante a ${entry.email}.`,
      })
    } else if (result.kind === 'duplicate') {
      setMessage({ tone: 'alert', text: `Esta persona ya está inscrita (RUT ${formatRut(person.rut)}).` })
    } else {
      setMessage({ tone: 'alert', text: 'No pudimos inscribir a esta persona. Intenta de nuevo.' })
    }
  }

  return (
    <Card id="exempt-title" title="Inscribir persona eximida de pago">
      <form noValidate onSubmit={handleSubmit} className="grid gap-5 sm:grid-cols-2">
        <Field id={fieldId('firstName')} label="Nombre" error={errorFor('firstName')}>
          {(a11y) => (
            <input
              {...a11y}
              type="text"
              autoComplete="off"
              maxLength={MAX_NAME_LENGTH}
              className={inputClass}
              value={person.firstName}
              onChange={(e) => set('firstName', e.target.value)}
            />
          )}
        </Field>

        <Field id={fieldId('lastName')} label="Apellido" error={errorFor('lastName')}>
          {(a11y) => (
            <input
              {...a11y}
              type="text"
              autoComplete="off"
              maxLength={MAX_NAME_LENGTH}
              className={inputClass}
              value={person.lastName}
              onChange={(e) => set('lastName', e.target.value)}
            />
          )}
        </Field>

        <Field id={fieldId('rut')} label="RUT" error={errorFor('rut')}>
          {(a11y) => (
            <input
              {...a11y}
              type="text"
              autoComplete="off"
              autoCapitalize="characters"
              placeholder="12345678-5"
              className={inputClass}
              value={person.rut}
              onChange={(e) => set('rut', e.target.value)}
              onBlur={() => {
                const formatted = formatRut(person.rut)
                if (formatted !== person.rut) set('rut', formatted)
              }}
            />
          )}
        </Field>

        <Field id={fieldId('age')} label="Edad" hint="En años. Si es menor de 1 año, escribe 0." error={errorFor('age')}>
          {(a11y) => (
            <input
              {...a11y}
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_AGE}
              step={1}
              className={inputClass}
              value={person.age ?? ''}
              onChange={(e) => set('age', e.target.value === '' ? null : Number(e.target.value))}
            />
          )}
        </Field>

        <div className="sm:col-span-2">
          <RadioGroup
            name={fieldId('sex')}
            legend="Sexo"
            options={SEX_OPTIONS}
            value={person.sex}
            onChange={(value) => set('sex', value)}
            error={errorFor('sex')}
          />
        </div>

        <Field
          id={fieldId('phone')}
          label="Teléfono"
          hint="Si es menor de edad, el del apoderado."
          error={errorFor('phone')}
        >
          {(a11y) => (
            <input
              {...a11y}
              type="tel"
              inputMode="tel"
              autoComplete="off"
              placeholder="+56 9 1234 5678"
              className={inputClass}
              value={person.phone}
              onChange={(e) => set('phone', e.target.value)}
              onBlur={() => {
                if (validatePhone(person.phone)) set('phone', formatPhone(person.phone))
              }}
            />
          )}
        </Field>

        <div className="sm:col-span-2">
          <Field
            id={fieldId('email')}
            label="Correo electrónico"
            hint="Aquí llegará el comprobante con el QR. Si es menor de edad, el del apoderado."
            error={errorFor('email')}
          >
            {(a11y) => (
              <EmailAutocompleteInput {...a11y} value={person.email} onChange={(value) => set('email', value)} />
            )}
          </Field>
        </div>

        <div className="sm:col-span-2">
          <RadioGroup
            name={fieldId('needsTransport')}
            legend="¿Viajará en el bus de acercamiento?"
            options={[
              { value: 'yes' as const, label: 'Sí', disabled: !transportAllowed },
              { value: 'no' as const, label: 'No' },
            ]}
            value={person.needsTransport === null ? '' : person.needsTransport ? 'yes' : 'no'}
            hint={transportHint}
            onChange={(value) => set('needsTransport', value === 'yes')}
            error={errorFor('needsTransport')}
          />
        </div>

        <div className="flex flex-col items-start gap-4 sm:col-span-2">
          <ResultMessage message={message} />
          <button type="submit" className={primaryButton} disabled={sending}>
            {sending ? 'Inscribiendo…' : 'Inscribir sin pago'}
          </button>
        </div>
      </form>
    </Card>
  )
}
