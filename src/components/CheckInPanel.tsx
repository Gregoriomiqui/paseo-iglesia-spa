import { useRef, useState } from 'react'
import { groupPaymentStatus, type RegisteredPerson } from '../domain/registrationLookup'
import type { CheckInResult } from '../infra/checkIn'
import { primaryButton, secondaryButton } from '../ui/styles'

const FAILURES = {
  forbidden: 'Tu cuenta no tiene permisos para registrar el ingreso.',
  not_found: 'No encontramos esta inscripción.',
  error: 'No pudimos guardar el ingreso. Intenta de nuevo.',
} as const

interface CheckInPanelProps {
  people: RegisteredPerson[]
  /** Guarda el ingreso y, si salió bien, recarga la inscripción antes de resolver. */
  onSetCheckIn: (checked: boolean) => Promise<CheckInResult>
}

/** Check-in de todo el grupo, solo para admins (SPEC-008 §6.5). Sin estado optimista. */
export function CheckInPanel({ people, onSetCheckIn }: CheckInPanelProps) {
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const inFlight = useRef(false)
  const allCheckedIn = people.length > 0 && people.every((p) => p.checkedIn)
  const paymentPending = groupPaymentStatus(people) === 'pending'

  async function handleClick() {
    if (inFlight.current) return
    inFlight.current = true
    setSaving(true)
    setFailure(null)
    const result = await onSetCheckIn(!allCheckedIn)
    inFlight.current = false
    setSaving(false)
    if (result.kind !== 'ok') setFailure(FAILURES[result.kind])
  }

  return (
    <section
      aria-labelledby="check-in-title"
      className="flex flex-col items-start gap-3 rounded-2xl border-2 border-brand bg-white p-5"
    >
      <h2 id="check-in-title" className="font-display text-xl font-bold text-ink">
        Check-in del grupo
      </h2>
      {paymentPending && (
        <p className="rounded-lg border-2 border-ocean px-4 py-2 font-bold text-ocean">El pago aún no está confirmado.</p>
      )}
      {allCheckedIn && <p className="text-lg font-bold text-brand">Grupo ingresado</p>}
      <button
        type="button"
        className={allCheckedIn ? secondaryButton : primaryButton}
        disabled={saving}
        onClick={handleClick}
      >
        {saving ? 'Guardando…' : allCheckedIn ? 'Deshacer ingreso' : 'Registrar ingreso del grupo'}
      </button>
      {failure && (
        <p role="alert" className="font-bold text-error">
          {failure}
        </p>
      )}
    </section>
  )
}
