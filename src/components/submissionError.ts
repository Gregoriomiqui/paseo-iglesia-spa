import { SubmitError } from '../infra/submitRegistration'

/** Qué mensaje mostrar cuando falla el envío (SPEC-005 §3.6). */
export type SubmissionErrorReason = 'connection' | 'rejected' | 'unavailable' | 'config'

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
      if (status === 429 || status >= 500) return 'unavailable'
      return 'rejected'
    }
  }
}
