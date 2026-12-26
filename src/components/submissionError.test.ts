import { describe, expect, it } from 'vitest'
import { SubmitError } from '../infra/submitRegistration'
import { toSubmissionErrorReason } from './submissionError'

describe('toSubmissionErrorReason', () => {
  it.each([
    [new SubmitError('timeout', 't'), 'connection'],
    [new SubmitError('network', 'n'), 'connection'],
    [new SubmitError('http', 'h', 408), 'connection'],
    [new SubmitError('http', 'h', 401), 'rejected'],
    [new SubmitError('http', 'h', 400), 'rejected'],
    [new SubmitError('http', 'h', 429), 'unavailable'],
    [new SubmitError('http', 'h', 503), 'unavailable'],
    [new SubmitError('config', 'c'), 'config'],
    [new Error('otro'), 'connection'],
  ])('%s → %s', (error, reason) => {
    expect(toSubmissionErrorReason(error)).toBe(reason)
  })

  it('U-49: 409 (voucher ya usado en otra inscripción) → voucher_used', () => {
    expect(toSubmissionErrorReason(new SubmitError('http', 'h', 409))).toBe('voucher_used')
  })
})
