import { useCallback, useRef, useState, type FormEvent } from 'react'
import { parseSearchInput, type ScanMode, type SearchTarget } from '../domain/adminSearch'
import { formatRegistrationDate, type RegisteredPerson } from '../domain/registrationLookup'
import { setCheckIn, type CheckInResult } from '../infra/checkIn'
import { fetchRegistration } from '../infra/registrationLookup'
import { findRegistrationIdsByRut } from '../infra/registrationSearch'
import { inputClass, primaryButton, secondaryButton } from '../ui/styles'
import { CheckInPanel } from './CheckInPanel'
import { Field } from './Field'
import { QrScannerView } from './QrScannerView'
import { RegistrationDetails } from './RegistrationDetails'
import { Toast } from './Toast'

interface Registration {
  id: string
  people: RegisteredPerson[]
}

type View =
  | { name: 'search' }
  | { name: 'scan'; mode: ScanMode }
  | { name: 'choose'; options: Registration[] }
  | { name: 'result'; registration: Registration }
  | { name: 'reload_failed'; id: string }

const NOT_FOUND = 'No encontramos una inscripción.'
const SEARCH_FAILED = 'No pudimos buscar. Intenta de nuevo.'

interface CheckInSearchProps {
  /** `false` cuando el tab está oculto: apaga la cámara. */
  active: boolean
  onSignOut: (options?: { expired?: boolean }) => void
}

/** Búsqueda por RUT, ID o QR y check-in del grupo (SPEC-010 §5.2). */
export function CheckInSearch({ active, onSignOut }: CheckInSearchProps) {
  const [view, setView] = useState<View>({ name: 'search' })
  const [query, setQuery] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [failure, setFailure] = useState<string | null>(null)
  const [searching, setSearching] = useState(false)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null)
  const dismissToast = useCallback(() => setToast(null), [])
  const scanMode = useRef<ScanMode | null>(null)
  const inFlight = useRef(false)
  /** Cambia con "Volver": una respuesta de antes se descarta. */
  const generation = useRef(0)

  async function loadGroups(ids: string[]) {
    const results = await Promise.all(ids.map((id) => fetchRegistration(id)))
    const groups: Registration[] = []
    for (const [index, result] of results.entries()) {
      if (result.kind === 'error') return SEARCH_FAILED
      if (result.kind === 'found') groups.push({ id: ids[index], people: result.people })
    }
    return groups.length > 0 ? groups : NOT_FOUND
  }

  async function search(target: SearchTarget) {
    if (inFlight.current) return
    inFlight.current = true
    setSearching(true)
    setFailure(null)
    setView({ name: 'search' })

    let outcome: Registration[] | string
    if (target.kind === 'id') {
      outcome = await loadGroups([target.id])
    } else {
      const found = await findRegistrationIdsByRut(target.rut)
      if (found.kind === 'forbidden') {
        onSignOut({ expired: true })
        return
      }
      if (found.kind === 'found') outcome = await loadGroups(found.ids)
      else outcome = found.kind === 'not_found' ? NOT_FOUND : SEARCH_FAILED
    }

    inFlight.current = false
    setSearching(false)
    if (typeof outcome === 'string') setFailure(outcome)
    else if (outcome.length === 1) setView({ name: 'result', registration: outcome[0] })
    else setView({ name: 'choose', options: outcome })
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const target = parseSearchInput(query)
    if (!target) {
      setFieldError('Escribe un RUT o un ID de registro válido')
      return
    }
    setFieldError(undefined)
    scanMode.current = null
    void search(target)
  }

  function startScan(mode: ScanMode) {
    scanMode.current = mode
    setFailure(null)
    setFieldError(undefined)
    setView({ name: 'scan', mode })
  }

  function goBack() {
    generation.current += 1
    setToast(null)
    setQuery('')
    setFailure(null)
    setView(scanMode.current ? { name: 'scan', mode: scanMode.current } : { name: 'search' })
  }

  async function reload(id: string) {
    const current = generation.current
    const result = await fetchRegistration(id)
    if (current !== generation.current) return
    setView(
      result.kind === 'found'
        ? { name: 'result', registration: { id, people: result.people } }
        : { name: 'reload_failed', id },
    )
  }

  /** Mientras guarda no se puede "Volver": el resultado, bueno o malo, se ve sobre su grupo. */
  async function handleSetCheckIn(id: string, checked: boolean): Promise<CheckInResult> {
    setSaving(true)
    const result = await setCheckIn(id, checked)
    if (result.kind !== 'ok') {
      setSaving(false)
      return result
    }
    setToast((previous) => ({
      key: (previous?.key ?? 0) + 1,
      text: checked ? 'Ingreso registrado' : 'Ingreso deshecho',
    }))
    await reload(id)
    setSaving(false)
    return result
  }

  const showingGroup = view.name === 'result' || view.name === 'choose' || view.name === 'reload_failed'

  return (
    <div className="flex flex-col gap-5">
      {showingGroup && (
        <button type="button" className={`${secondaryButton} self-start`} disabled={saving} onClick={goBack}>
          Volver
        </button>
      )}

      {view.name === 'scan' && active && (
        <QrScannerView
          mode={view.mode}
          onTarget={(target) => void search(target)}
          onCancel={() => setView({ name: 'search' })}
        />
      )}

      {view.name === 'search' && (
        <>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button type="button" className={primaryButton} disabled={searching} onClick={() => startScan('receipt')}>
              Escanear comprobante
            </button>
            <button type="button" className={primaryButton} disabled={searching} onClick={() => startScan('idCard')}>
              Escanear carnet
            </button>
          </div>
          <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Field id="search-query" label="RUT o ID de registro" error={fieldError}>
              {(a11y) => (
                <input
                  {...a11y}
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  className={inputClass}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              )}
            </Field>
            <button type="submit" className={`${secondaryButton} self-start`} disabled={searching}>
              Buscar
            </button>
          </form>
          {searching && (
            <p role="status" className="text-muted">
              Buscando…
            </p>
          )}
          {failure && (
            <p role="alert" className="font-bold text-error">
              {failure}
            </p>
          )}
        </>
      )}

      {view.name === 'choose' && (
        <div className="flex flex-col gap-3">
          <p className="text-ink">Hay más de una inscripción con ese RUT. Elige una:</p>
          {view.options.map((option) => {
            const main = option.people.find((p) => p.isPrincipal) ?? option.people[0]
            return (
              <button
                key={option.id}
                type="button"
                className={`${secondaryButton} flex-col py-2`}
                onClick={() => setView({ name: 'result', registration: option })}
              >
                <span>{main.fullName}</span>
                <span className="text-sm font-normal">{formatRegistrationDate(main.registeredAt)}</span>
              </button>
            )
          })}
        </div>
      )}

      {view.name === 'result' && (
        <RegistrationDetails
          people={view.registration.people}
          checkIn={
            <CheckInPanel
              key={view.registration.id}
              people={view.registration.people}
              onSetCheckIn={(checked) => handleSetCheckIn(view.registration.id, checked)}
            />
          }
        />
      )}

      {view.name === 'reload_failed' && (
        <div className="flex flex-col items-start gap-4">
          <p role="alert" className="text-lg font-bold text-error">
            No pudimos cargar la inscripción.
          </p>
          <button type="button" className={primaryButton} onClick={() => void reload(view.id)}>
            Reintentar
          </button>
        </div>
      )}

      {toast && <Toast key={toast.key} message={toast.text} onDone={dismissToast} />}
    </div>
  )
}
