import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkIsAdmin, getSessionEmail, onAuthChange, signOut } from '../infra/adminAuth'
import { useAdminSession } from './useAdminSession'

vi.mock('../infra/adminAuth', () => ({
  getSessionEmail: vi.fn(),
  checkIsAdmin: vi.fn(),
  onAuthChange: vi.fn(),
  signOut: vi.fn(),
}))

const EMAIL = 'admin@iglesia.cl'
let authListener: (() => void) | null = null
const unsubscribe = vi.fn()

beforeEach(() => {
  authListener = null
  vi.mocked(onAuthChange).mockImplementation((callback) => {
    authListener = callback
    return unsubscribe
  })
  vi.mocked(signOut).mockResolvedValue()
})

afterEach(() => {
  vi.clearAllMocks()
})

/** Simula un aviso de Supabase (login o logout). */
async function emitAuthChange() {
  await act(async () => {
    authListener?.()
  })
}

describe('useAdminSession', () => {
  it('AD-15: sin sesión → signed_out, sin consultar is_admin', async () => {
    vi.mocked(getSessionEmail).mockResolvedValue(null)
    const { result } = renderHook(() => useAdminSession())

    expect(result.current.session).toEqual({ status: 'loading' })
    await waitFor(() => expect(result.current.session).toEqual({ status: 'signed_out', expired: false }))
    expect(checkIsAdmin).not.toHaveBeenCalled()
  })

  it('AD-15: sesión + is_admin true → admin; false → not_admin', async () => {
    vi.mocked(getSessionEmail).mockResolvedValue(EMAIL)
    vi.mocked(checkIsAdmin).mockResolvedValue(true)
    const admin = renderHook(() => useAdminSession())
    await waitFor(() => expect(admin.result.current.session).toEqual({ status: 'admin', email: EMAIL }))

    vi.mocked(checkIsAdmin).mockResolvedValue(false)
    const notAdmin = renderHook(() => useAdminSession())
    await waitFor(() => expect(notAdmin.result.current.session).toEqual({ status: 'not_admin', email: EMAIL }))
  })

  it("AD-15: is_admin 'error' → error, y retry vuelve a consultar", async () => {
    vi.mocked(getSessionEmail).mockResolvedValue(EMAIL)
    vi.mocked(checkIsAdmin).mockResolvedValue('error')
    const { result } = renderHook(() => useAdminSession())
    await waitFor(() => expect(result.current.session).toEqual({ status: 'error' }))

    vi.mocked(checkIsAdmin).mockResolvedValue(true)
    act(() => result.current.retry())

    expect(result.current.session).toEqual({ status: 'loading' })
    await waitFor(() => expect(result.current.session).toEqual({ status: 'admin', email: EMAIL }))
    expect(checkIsAdmin).toHaveBeenCalledTimes(2)
  })

  it('AD-16: un login y luego un logout actualizan el estado', async () => {
    vi.mocked(getSessionEmail).mockResolvedValue(null)
    vi.mocked(checkIsAdmin).mockResolvedValue(true)
    const { result } = renderHook(() => useAdminSession())
    await waitFor(() => expect(result.current.session.status).toBe('signed_out'))

    vi.mocked(getSessionEmail).mockResolvedValue(EMAIL)
    await emitAuthChange()
    await waitFor(() => expect(result.current.session).toEqual({ status: 'admin', email: EMAIL }))

    vi.mocked(getSessionEmail).mockResolvedValue(null)
    await emitAuthChange()
    await waitFor(() => expect(result.current.session).toEqual({ status: 'signed_out', expired: false }))
    expect(checkIsAdmin).toHaveBeenCalledTimes(1)
  })

  it('AD-16: se desuscribe al desmontar', async () => {
    vi.mocked(getSessionEmail).mockResolvedValue(null)
    const { unmount } = renderHook(() => useAdminSession())
    await waitFor(() => expect(onAuthChange).toHaveBeenCalled())

    unmount()
    expect(unsubscribe).toHaveBeenCalled()
  })

  it('AD-30: signOut({ expired: true }) deja signed_out con expired hasta el próximo login', async () => {
    vi.mocked(getSessionEmail).mockResolvedValue(EMAIL)
    vi.mocked(checkIsAdmin).mockResolvedValue(true)
    const { result } = renderHook(() => useAdminSession())
    await waitFor(() => expect(result.current.session.status).toBe('admin'))

    vi.mocked(getSessionEmail).mockResolvedValue(null)
    await act(() => result.current.signOut({ expired: true }))
    expect(signOut).toHaveBeenCalled()
    expect(result.current.session).toEqual({ status: 'signed_out', expired: true })

    // El aviso SIGNED_OUT que dispara supabase-js no borra el aviso de sesión expirada.
    await emitAuthChange()
    expect(result.current.session).toEqual({ status: 'signed_out', expired: true })

    vi.mocked(getSessionEmail).mockResolvedValue(EMAIL)
    await emitAuthChange()
    await waitFor(() => expect(result.current.session).toEqual({ status: 'admin', email: EMAIL }))

    vi.mocked(getSessionEmail).mockResolvedValue(null)
    await act(() => result.current.signOut())
    expect(result.current.session).toEqual({ status: 'signed_out', expired: false })
  })

  it('AD-16: una respuesta vieja no pisa a una más nueva', async () => {
    let resolveFirst: (v: boolean) => void = () => {}
    vi.mocked(getSessionEmail).mockResolvedValue(EMAIL)
    vi.mocked(checkIsAdmin).mockReturnValueOnce(new Promise((r) => (resolveFirst = r)))
    const { result } = renderHook(() => useAdminSession())
    await waitFor(() => expect(checkIsAdmin).toHaveBeenCalledTimes(1))

    vi.mocked(getSessionEmail).mockResolvedValue(null)
    await emitAuthChange()
    await waitFor(() => expect(result.current.session.status).toBe('signed_out'))

    await act(async () => resolveFirst(true))
    expect(result.current.session.status).toBe('signed_out')
  })
})
