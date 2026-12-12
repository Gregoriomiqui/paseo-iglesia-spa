import { useEffect, useRef, useState } from 'react'
import { privacyPolicy } from '../content/legal/privacyPolicy'
import { termsAndConditions } from '../content/legal/termsAndConditions'
import { buildConsentRecord, validateConsent, type ConsentState } from '../domain/consent'
import { calculateRegistrationSummary } from '../domain/fares'
import { buildMakePayload } from '../domain/makePayload'
import { isBusFull } from '../domain/transport'
import { createEmptyParticipant, getFullName, MAX_PARTICIPANTS, validateParticipant } from '../domain/participant'
import type { Participant, PaymentData } from '../domain/types'
import { compressVoucher } from '../infra/compressVoucher'
import { fileToDataUrl } from '../infra/fileToDataUrl'
import { submitRegistration } from '../infra/submitRegistration'
import { fetchSeatsTaken } from '../infra/transportAvailability'
import { ParticipantStep } from './ParticipantStep'
import { PaymentStep } from './PaymentStep'
import { toSubmissionErrorReason, type SubmissionErrorReason } from './submissionError'
import { SubmittingOverlay } from './SubmittingOverlay'
import { SuccessScreen } from './SuccessScreen'
import type { SubmissionStatus } from './types'
import { textButton } from '../ui/styles'

export function RegistrationWizard() {
  const nextId = useRef(1)
  const containerRef = useRef<HTMLDivElement>(null)

  const [participants, setParticipants] = useState<Participant[]>(() => [createEmptyParticipant('participant-0', true)])
  const [currentStepIndex, setCurrentStepIndex] = useState(0)
  const [paymentData, setPaymentData] = useState<PaymentData>({ depositMadeBy: '', voucher: null })
  const [consent, setConsent] = useState<ConsentState>({ acceptedTerms: false, acceptedPrivacy: false, acceptedImages: false })
  const [submissionStatus, setSubmissionStatus] = useState<SubmissionStatus>('idle')
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})
  const [errorReason, setErrorReason] = useState<SubmissionErrorReason>('connection')
  const [retrying, setRetrying] = useState(false)
  /** Última eliminación, para "Deshacer" (SPEC-005 §8). Se descarta con la siguiente acción del wizard. */
  const [lastRemoved, setLastRemoved] = useState<{ participant: Participant; index: number } | null>(null)

  /** Asientos tomados en el bus; `null` mientras carga o si no se pudo consultar (SPEC-006). */
  const [seatsTaken, setSeatsTaken] = useState<number | null>(null)
  const busFull = isBusFull(seatsTaken)

  useEffect(() => {
    let active = true
    fetchSeatsTaken().then((seats) => {
      if (active) setSeatsTaken(seats)
    })
    return () => {
      active = false
    }
  }, [])

  /** Bloqueo síncrono contra el doble clic: React aún no re-renderizó el botón deshabilitado. */
  const inFlight = useRef(false)
  /** Se reutiliza en los reintentos mientras los datos no cambien (SPEC-005 §3.2). */
  const submissionId = useRef<string | null>(null)

  const submitting = submissionStatus === 'submitting'

  // Mientras se envía, el navegador pide confirmación antes de cerrar o recargar.
  useEffect(() => {
    if (!submitting) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [submitting])

  const isPaymentStep = currentStepIndex >= participants.length
  const totalSteps = participants.length + 1

  /** Un RUT repetido se marca en el participante que lo ingresó después. */
  const previousRuts = (index: number) =>
    participants
      .slice(0, index)
      .map((p) => p.rut)
      .filter((rut) => rut.trim() !== '')
  const isInvalid = (index: number) => Object.keys(validateParticipant(participants[index], previousRuts(index), { busFull })).length > 0

  /** Otra inscripción: el próximo envío lleva un `submissionId` nuevo. */
  function dataChanged() {
    submissionId.current = null
  }

  function goTo(index: number) {
    setLastRemoved(null)
    setCurrentStepIndex(index)
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    containerRef.current?.scrollIntoView?.({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  }

  function reveal(id: string) {
    setRevealed((r) => ({ ...r, [id]: true }))
  }

  function updateParticipant(updated: Participant) {
    dataChanged()
    setParticipants((ps) => ps.map((p) => (p.id === updated.id ? updated : p)))
  }

  function addParticipant() {
    const participant = createEmptyParticipant(`participant-${nextId.current++}`, false)
    dataChanged()
    setParticipants((ps) => [...ps, participant])
    goTo(participants.length)
  }

  function removeParticipant(index: number) {
    dataChanged()
    setParticipants((ps) => ps.filter((_, i) => i !== index))
    goTo(index - 1)
    setLastRemoved({ participant: participants[index], index })
  }

  function undoRemove() {
    if (!lastRemoved) return
    const { participant: removed, index } = lastRemoved
    dataChanged()
    setParticipants((ps) => [...ps.slice(0, index), removed, ...ps.slice(index)])
    goTo(index)
  }

  function updatePayment(data: PaymentData) {
    dataChanged()
    setPaymentData(data)
  }

  function continueToPayment() {
    const invalidIndex = isInvalid(currentStepIndex)
      ? currentStepIndex
      : participants.findIndex((_, i) => isInvalid(i))
    if (invalidIndex === -1) {
      goTo(participants.length)
      return
    }
    reveal(participants[invalidIndex].id)
    if (invalidIndex !== currentStepIndex) goTo(invalidIndex)
  }

  async function submit() {
    if (inFlight.current) return
    if (!paymentData.voucher || Object.keys(validateConsent(consent)).length > 0) return
    inFlight.current = true
    submissionId.current ??= crypto.randomUUID()
    setLastRemoved(null)
    setRetrying(false)
    setSubmissionStatus('submitting')
    try {
      const voucherDataUrl = await fileToDataUrl(await compressVoucher(paymentData.voucher))
      const consentRecord = buildConsentRecord(
        { privacy: privacyPolicy.version, terms: termsAndConditions.version },
        new Date(),
        consent,
      )
      await submitRegistration(
        buildMakePayload(participants, paymentData, voucherDataUrl, consentRecord, submissionId.current),
        { onRetry: () => setRetrying(true) },
      )
      setSubmissionStatus('success')
      containerRef.current?.scrollIntoView?.({ block: 'start' })
    } catch (error) {
      console.error(error)
      setErrorReason(toSubmissionErrorReason(error))
      setSubmissionStatus('error')
    } finally {
      inFlight.current = false
    }
  }

  if (submissionStatus === 'success') {
    return (
      <div ref={containerRef} className="scroll-mt-6">
        <SuccessScreen
          email={participants[0].email.trim()}
          participantCount={participants.length}
          total={calculateRegistrationSummary(participants).total}
        />
      </div>
    )
  }

  const participant = participants[currentStepIndex]

  return (
    <div ref={containerRef} className="flex scroll-mt-6 flex-col gap-6">
      <div>
        <p className="text-sm font-bold text-muted">
          Paso {currentStepIndex + 1} de {totalSteps}
        </p>
        <div aria-hidden="true" className="mt-2 flex gap-1.5">
          {Array.from({ length: totalSteps }, (_, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= currentStepIndex ? 'bg-brand' : 'bg-line'}`} />
          ))}
        </div>
      </div>

      <div role="status">
        {lastRemoved && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-l-4 border-ocean bg-white px-4 py-3">
            <p>
              {getFullName(lastRemoved.participant).trim() ? (
                <>
                  Eliminaste a <strong>{getFullName(lastRemoved.participant).trim()}</strong>.
                </>
              ) : (
                `Eliminaste al participante ${lastRemoved.index + 1}.`
              )}
            </p>
            <button type="button" className={textButton} onClick={undoRemove}>
              Deshacer
            </button>
          </div>
        )}
      </div>

      {isPaymentStep ? (
        <PaymentStep
          participants={participants}
          paymentData={paymentData}
          onChange={updatePayment}
          consent={consent}
          onConsentChange={setConsent}
          onBack={() => goTo(participants.length - 1)}
          onSubmit={submit}
          status={submissionStatus}
          errorReason={errorReason}
        />
      ) : (
        <ParticipantStep
          key={participant.id}
          participant={participant}
          previousRuts={previousRuts(currentStepIndex)}
          stepNumber={currentStepIndex + 1}
          totalParticipants={participants.length}
          isLast={currentStepIndex === participants.length - 1}
          canAddMore={participants.length < MAX_PARTICIPANTS}
          revealErrors={Boolean(revealed[participant.id])}
          busFull={busFull}
          onChange={updateParticipant}
          onRevealErrors={() => reveal(participant.id)}
          onAddAnother={addParticipant}
          onNext={() => goTo(currentStepIndex + 1)}
          onContinueToPayment={continueToPayment}
          onBack={currentStepIndex > 0 ? () => goTo(currentStepIndex - 1) : undefined}
          onRemove={participant.isPrincipal ? undefined : () => removeParticipant(currentStepIndex)}
        />
      )}

      {submitting && <SubmittingOverlay retrying={retrying} />}
    </div>
  )
}
