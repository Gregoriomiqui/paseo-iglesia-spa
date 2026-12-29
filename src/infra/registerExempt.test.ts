import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExemptPayload } from '../domain/exemptRegistration'
import { EXEMPT_TIMEOUT_MS, registerExempt } from './adminActions'

const getToken = vi.fn<() => Promise<string | null>>()

const PAYLOAD: ExemptPayload = {
  participants: [
    {
      nameAndLastName: 'David Pérez',
      rut: '12345678-5',
      age: 9,
      sex: 'masculino',
      phone: '+56940399854',
      email: 'apoderado@gmail.com',
      needsTransport: true,
    },
  ],
}

beforeEach(() => {
  vi.stubEnv('VITE_MAKE_EXEMPT_URL', 'https://hook.test/eximido')
  vi.stubEnv('VITE_MAKE_API_KEY', 'clave-de-prueba')
  getToken.mockResolvedValue('token-123')
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('registerExempt', () => {
  it('EX-07: POST a VITE_MAKE_EXEMPT_URL con el body y los tres headers', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    vi.stubGlobal('fetch', fetchMock)

    await expect(registerExempt(PAYLOAD, { getToken })).resolves.toEqual({ kind: 'ok' })
    expect(fetchMock).toHaveBeenCalledWith('https://hook.test/eximido', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-make-apikey': 'clave-de-prueba',
        Authorization: 'Bearer token-123',
      },
      body: JSON.stringify(PAYLOAD),
      signal: expect.any(AbortSignal),
    })
  })

  it.each([
    [401, 'unauthorized'],
    [403, 'unauthorized'],
    [409, 'duplicate'],
    [404, 'error'],
    [500, 'error'],
  ])('EX-08: respuesta %i → %s', async (status, kind) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status }))

    await expect(registerExempt(PAYLOAD, { getToken })).resolves.toEqual({ kind })
  })

  it('EX-09: espera 120 s antes de cortar', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
        }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = registerExempt(PAYLOAD, { getToken })
    await vi.advanceTimersByTimeAsync(EXEMPT_TIMEOUT_MS - 1)
    expect((fetchMock.mock.calls[0][1] as RequestInit).signal?.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(1)

    expect(EXEMPT_TIMEOUT_MS).toBe(120_000)
    await expect(result).resolves.toEqual({ kind: 'error' })
  })

  it('EX-09: fetch rechaza → error, sin lanzar', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    await expect(registerExempt(PAYLOAD, { getToken })).resolves.toEqual({ kind: 'error' })
  })

  it('EX-10: sin URL o sin API key → error; sin token → unauthorized; fetch no se llama', async () => {
    vi.stubGlobal('fetch', vi.fn())

    vi.stubEnv('VITE_MAKE_EXEMPT_URL', '')
    await expect(registerExempt(PAYLOAD, { getToken })).resolves.toEqual({ kind: 'error' })

    vi.stubEnv('VITE_MAKE_EXEMPT_URL', 'https://hook.test/eximido')
    vi.stubEnv('VITE_MAKE_API_KEY', '')
    await expect(registerExempt(PAYLOAD, { getToken })).resolves.toEqual({ kind: 'error' })

    vi.stubEnv('VITE_MAKE_API_KEY', 'clave-de-prueba')
    getToken.mockResolvedValue(null)
    await expect(registerExempt(PAYLOAD, { getToken })).resolves.toEqual({ kind: 'unauthorized' })

    expect(fetch).not.toHaveBeenCalled()
  })
})
