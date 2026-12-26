import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ADMIN_ACTION_TIMEOUT_MS, approveVoucher, resendReceipt } from './adminActions'

const ID = '3f2b8c1e-9a4d-4c2b-8f1e-2d3c4b5a6f70'
const getToken = vi.fn<() => Promise<string | null>>()

const HEADERS = {
  'Content-Type': 'application/json',
  'x-make-apikey': 'clave-de-prueba',
  Authorization: 'Bearer token-123',
}

/** Las dos acciones comparten contrato: los casos comunes se prueban con ambas. */
const ACTIONS = [
  { name: 'approveVoucher', run: () => approveVoucher(ID, { getToken }) },
  { name: 'resendReceipt', run: () => resendReceipt('12.345.678-5', { getToken }) },
] as const

beforeEach(() => {
  vi.stubEnv('VITE_MAKE_APPROVE_URL', 'https://hook.test/aprobar')
  vi.stubEnv('VITE_MAKE_RESEND_URL', 'https://hook.test/reenviar')
  vi.stubEnv('VITE_MAKE_API_KEY', 'clave-de-prueba')
  getToken.mockResolvedValue('token-123')
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('approveVoucher', () => {
  it('AD-07: POST a VITE_MAKE_APPROVE_URL con el id y el token de la sesión', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    vi.stubGlobal('fetch', fetchMock)

    await expect(approveVoucher(` ${ID} `, { getToken })).resolves.toEqual({ kind: 'ok' })
    expect(fetchMock).toHaveBeenCalledWith('https://hook.test/aprobar', {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({ registration_id: ID }),
      signal: expect.any(AbortSignal),
    })
  })
})

describe('resendReceipt', () => {
  it('AD-08: POST a VITE_MAKE_RESEND_URL con el RUT normalizado', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    vi.stubGlobal('fetch', fetchMock)

    await expect(resendReceipt('12.345.678-k', { getToken })).resolves.toEqual({ kind: 'ok' })
    expect(fetchMock).toHaveBeenCalledWith('https://hook.test/reenviar', {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({ rut: '12345678-K' }),
      signal: expect.any(AbortSignal),
    })
  })
})

describe.each(ACTIONS)('$name', ({ run }) => {
  it.each([
    [401, 'unauthorized'],
    [403, 'unauthorized'],
    [404, 'not_found'],
    [500, 'error'],
    [400, 'error'],
  ])('AD-09: respuesta %i → %s', async (status, kind) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status }))

    await expect(run()).resolves.toEqual({ kind })
  })

  it('AD-10: fetch rechaza → error, sin lanzar', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    await expect(run()).resolves.toEqual({ kind: 'error' })
  })

  it('AD-10: Make no responde en 30 s → error', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
          }),
      ),
    )

    const result = run()
    await vi.advanceTimersByTimeAsync(ADMIN_ACTION_TIMEOUT_MS)

    await expect(result).resolves.toEqual({ kind: 'error' })
  })

  it('AD-11: sin token → unauthorized y no hace la petición', async () => {
    getToken.mockResolvedValue(null)
    vi.stubGlobal('fetch', vi.fn())

    await expect(run()).resolves.toEqual({ kind: 'unauthorized' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('AD-11: sin API key → error y no hace la petición', async () => {
    vi.stubEnv('VITE_MAKE_API_KEY', '')
    vi.stubGlobal('fetch', vi.fn())

    await expect(run()).resolves.toEqual({ kind: 'error' })
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('AD-11: sin URL configurada', () => {
  it('approveVoucher → error y no hace la petición', async () => {
    vi.stubEnv('VITE_MAKE_APPROVE_URL', '')
    vi.stubGlobal('fetch', vi.fn())

    await expect(approveVoucher(ID, { getToken })).resolves.toEqual({ kind: 'error' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('resendReceipt → error y no hace la petición', async () => {
    vi.stubEnv('VITE_MAKE_RESEND_URL', '')
    vi.stubGlobal('fetch', vi.fn())

    await expect(resendReceipt('12.345.678-5', { getToken })).resolves.toEqual({ kind: 'error' })
    expect(fetch).not.toHaveBeenCalled()
  })
})
