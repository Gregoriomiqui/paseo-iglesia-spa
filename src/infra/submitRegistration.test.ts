import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MakePayload } from '../domain/types'
import { fileToDataUrl } from './fileToDataUrl'
import { SubmitError, submitRegistration } from './submitRegistration'

const PAYLOAD: MakePayload = {
  submissionId: 'id-123',
  depositMadeBy: 'María',
  voucher: 'data:image/png;base64,AA==',
  voucherMimeType: 'image/png',
  consent: { privacyVersion: '2026-12-01', termsVersion: '2026-12-01', acceptedAt: '2026-11-27T15:04:05.000Z', imagesAuthorized: true },
  participants: [],
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('submitRegistration', () => {
  it('hace POST JSON a VITE_MAKE_WEBHOOK_URL con la API key en x-make-apikey', async () => {
    vi.stubEnv('VITE_MAKE_WEBHOOK_URL', 'https://hook.test/abc')
    vi.stubEnv('VITE_MAKE_API_KEY', 'clave-de-prueba')
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    vi.stubGlobal('fetch', fetchMock)

    await submitRegistration(PAYLOAD)

    expect(fetchMock).toHaveBeenCalledWith('https://hook.test/abc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-make-apikey': 'clave-de-prueba', 'Idempotency-Key': 'id-123' },
      body: JSON.stringify(PAYLOAD),
      signal: expect.any(AbortSignal),
    })
  })

  it('lanza error ante una respuesta que no es 2xx', async () => {
    vi.stubEnv('VITE_MAKE_WEBHOOK_URL', 'https://hook.test/abc')
    vi.stubEnv('VITE_MAKE_API_KEY', 'clave-de-prueba')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }))

    await expect(submitRegistration(PAYLOAD)).rejects.toThrow('500')
  })

  it('lanza error si falta la API key y no hace la petición', async () => {
    vi.stubEnv('VITE_MAKE_WEBHOOK_URL', 'https://hook.test/abc')
    vi.stubEnv('VITE_MAKE_API_KEY', '')
    vi.stubGlobal('fetch', vi.fn())

    await expect(submitRegistration(PAYLOAD)).rejects.toThrow('VITE_MAKE_API_KEY')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('lanza error si falta la URL del webhook', async () => {
    vi.stubEnv('VITE_MAKE_WEBHOOK_URL', '')
    vi.stubEnv('VITE_MAKE_API_KEY', 'clave-de-prueba')
    vi.stubGlobal('fetch', vi.fn())

    await expect(submitRegistration(PAYLOAD)).rejects.toThrow('VITE_MAKE_WEBHOOK_URL')
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('submitRegistration: timeout, reintento y errores', () => {
  const CONFIG = { url: 'https://hook.test/abc', apiKey: 'clave-de-prueba' }

  /** fetch que nunca responde, pero rechaza con AbortError si se aborta su señal. */
  function hangingFetch() {
    return vi.fn((_url: string, init: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
      })
    })
  }

  afterEach(() => {
    vi.useRealTimers()
  })

  it('U-18: aborta a los 120 s y lanza SubmitError de tipo timeout', async () => {
    vi.useFakeTimers()
    const fetchMock = hangingFetch()
    vi.stubGlobal('fetch', fetchMock)

    const result = submitRegistration(PAYLOAD, { ...CONFIG, autoRetry: false })
    const assertion = expect(result).rejects.toMatchObject({ name: 'SubmitError', kind: 'timeout' })
    await vi.advanceTimersByTimeAsync(119_999)
    expect((fetchMock.mock.calls[0][1] as RequestInit).signal?.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await assertion
  })

  it('U-19: reintenta una vez tras 2 s ante un 503, con el mismo Idempotency-Key', async () => {
    vi.useFakeTimers()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: true, status: 200 })
    vi.stubGlobal('fetch', fetchMock)
    const onRetry = vi.fn()

    const result = submitRegistration(PAYLOAD, { ...CONFIG, autoRetry: true, onRetry })
    await vi.advanceTimersByTimeAsync(1_999)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(onRetry).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    await expect(result).resolves.toBeUndefined()

    expect(fetchMock).toHaveBeenCalledTimes(2)
    const keys = fetchMock.mock.calls.map(([, init]) => (init as RequestInit & { headers: Record<string, string> }).headers['Idempotency-Key'])
    expect(keys).toEqual(['id-123', 'id-123'])
  })

  it('reintenta como máximo una vez: dos 503 seguidos terminan en error', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 503 })
    vi.stubGlobal('fetch', fetchMock)

    const result = submitRegistration(PAYLOAD, { ...CONFIG, autoRetry: true })
    const assertion = expect(result).rejects.toMatchObject({ kind: 'http', status: 503 })
    await vi.advanceTimersByTimeAsync(2_000)
    await assertion
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('U-20: un 401 no se reintenta y lanza SubmitError http con su status', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 401 })
    vi.stubGlobal('fetch', fetchMock)

    const error = await submitRegistration(PAYLOAD, { ...CONFIG, autoRetry: true }).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(SubmitError)
    expect(error).toMatchObject({ kind: 'http', status: 401 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('un error de red lanza SubmitError de tipo network', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    await expect(submitRegistration(PAYLOAD, { ...CONFIG, autoRetry: false })).rejects.toMatchObject({ kind: 'network' })
  })

  it('U-21: envía Idempotency-Key igual a payload.submissionId', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    vi.stubGlobal('fetch', fetchMock)

    await submitRegistration(PAYLOAD, CONFIG)

    expect((fetchMock.mock.calls[0][1] as RequestInit).headers).toMatchObject({ 'Idempotency-Key': 'id-123' })
  })

  it('la falta de configuración es un SubmitError de tipo config', async () => {
    vi.stubGlobal('fetch', vi.fn())

    await expect(submitRegistration(PAYLOAD, { url: '', apiKey: 'x' })).rejects.toMatchObject({ kind: 'config' })
  })
})

describe('fileToDataUrl', () => {
  it('convierte una imagen a data URL base64 con su tipo', async () => {
    const file = new File([new Uint8Array([137, 80, 78, 71])], 'v.png', { type: 'image/png' })
    await expect(fileToDataUrl(file)).resolves.toBe('data:image/png;base64,iVBORw==')
  })
})
