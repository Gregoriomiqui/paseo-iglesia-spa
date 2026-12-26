import { SubmitError } from '../infra/submitRegistration'

/** Qué mensaje mostrar cuando falla el envío (SPEC-005 §3.6). */
export type SubmissionErrorReason = 'connection' | 'rejected' | 'voucher_used' | 'unavailable' | 'config'

export function toSubmissionErrorReason(error: unknown): SubmissionErrorReason {
  if (!(error instanceof SubmitError)) return 'connection'
  switch (error.kind) {
    case 'config':
      return 'config'
    case 'timeout':
    case 'network':
      return 'connection'
    case 'http': {
      const status = error.status ?? 0
      if (status === 408) return 'connection'
      // Make responde 409 cuando el comprobante ya se usó en otra inscripción (SPEC-005 §3.6).
      if (status === 409) return 'voucher_used'
      if (status === 429 || status >= 500) return 'unavailable'
      return 'rejected'
    }
  }
}
