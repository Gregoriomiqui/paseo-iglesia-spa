import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const rpc = vi.fn()
  const auth = {
    signInWithPassword: vi.fn(),
    signOut: vi.fn(),
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
  }
  return { rpc, auth, abortSignal: vi.fn(), createClient: vi.fn(() => ({ rpc, auth })) }
})
const { rpc, auth, abortSignal } = mocks

vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }))

/** El cliente se guarda en el módulo: cada test importa una copia nueva. */
async function load() {
  vi.resetModules()
  return import('./adminAuth')
}

function rpcRespondsWith(result: { data: unknown; error: unknown; status?: number }) {
  abortSignal.mockResolvedValue(result)
  rpc.mockReturnValue({ abortSignal })
}

const session = { access_token: 'token-123', user: { email: 'admin@iglesia.cl' } }

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://proyecto.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_prueba')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

describe('signIn', () => {
  it('AD-02: inicia sesión con el email recortado y la contraseña', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { session }, error: null })
    const { signIn } = await load()

    await expect(signIn('  admin@iglesia.cl ', ' clave secreta ')).resolves.toEqual({ kind: 'ok' })
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'admin@iglesia.cl', password: ' clave secreta ' })
  })

  it('AD-03: credenciales incorrectas → invalid_credentials', async () => {
    const { signIn } = await load()

    auth.signInWithPassword.mockResolvedValue({ data: {}, error: { code: 'invalid_credentials', status: 400 } })
    await expect(signIn('a@b.cl', 'x')).resolves.toEqual({ kind: 'invalid_credentials' })

    auth.signInWithPassword.mockResolvedValue({ data: {}, error: { status: 400 } })
    await expect(signIn('a@b.cl', 'x')).resolves.toEqual({ kind: 'invalid_credentials' })
  })

  it('AD-04: otro error, excepción o falta de configuración → error, sin lanzar', async () => {
    const { signIn } = await load()

    auth.signInWithPassword.mockResolvedValue({ data: {}, error: { code: 'email_not_confirmed', status: 400 } })
    await expect(signIn('a@b.cl', 'x')).resolves.toEqual({ kind: 'error' })

    auth.signInWithPassword.mockResolvedValue({ data: {}, error: { status: 500 } })
    await expect(signIn('a@b.cl', 'x')).resolves.toEqual({ kind: 'error' })

    auth.signInWithPassword.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(signIn('a@b.cl', 'x')).resolves.toEqual({ kind: 'error' })
  })

  it('AD-04: sin variables de entorno → error', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    const { signIn } = await load()

    await expect(signIn('a@b.cl', 'x')).resolves.toEqual({ kind: 'error' })
    expect(auth.signInWithPassword).not.toHaveBeenCalled()
  })
})

describe('signOut', () => {
  it('AD-04: cierra solo la sesión local e ignora errores', async () => {
    auth.signOut.mockRejectedValue(new Error('offline'))
    const { signOut } = await load()

    await expect(signOut()).resolves.toBeUndefined()
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })
})

describe('getAccessToken / getSessionEmail', () => {
  it('AD-02: leen el token y el email de la sesión vigente', async () => {
    auth.getSession.mockResolvedValue({ data: { session }, error: null })
    const { getAccessToken, getSessionEmail } = await load()

    await expect(getAccessToken()).resolves.toBe('token-123')
    await expect(getSessionEmail()).resolves.toBe('admin@iglesia.cl')
  })

  it('AD-04: sin sesión, con error o sin configuración devuelven null', async () => {
    const { getAccessToken, getSessionEmail } = await load()

    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    await expect(getAccessToken()).resolves.toBeNull()
    await expect(getSessionEmail()).resolves.toBeNull()

    auth.getSession.mockRejectedValue(new Error('boom'))
    await expect(getAccessToken()).resolves.toBeNull()
    await expect(getSessionEmail()).resolves.toBeNull()

    vi.stubEnv('VITE_SUPABASE_URL', '')
    const fresh = await load()
    await expect(fresh.getAccessToken()).resolves.toBeNull()
  })
})

describe('onAuthChange', () => {
  it('AD-16: avisa de login y logout, pero no de la sesión inicial ni de la renovación del token', async () => {
    const unsubscribe = vi.fn()
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe } } })
    const { onAuthChange } = await load()
    const callback = vi.fn()

    const stop = onAuthChange(callback)
    const listener = auth.onAuthStateChange.mock.calls[0][0] as (event: string) => void
    listener('INITIAL_SESSION')
    listener('TOKEN_REFRESHED')
    expect(callback).not.toHaveBeenCalled()
    listener('SIGNED_IN')
    listener('SIGNED_OUT')
    expect(callback).toHaveBeenCalledTimes(2)

    stop()
    expect(unsubscribe).toHaveBeenCalled()
  })

  it('AD-16: sin configuración devuelve una función vacía', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    const { onAuthChange } = await load()

    expect(() => onAuthChange(vi.fn())()).not.toThrow()
  })
})

describe('checkIsAdmin', () => {
  it('AD-05: devuelve lo que responde is_admin; 42501 o 401 → false', async () => {
    const { checkIsAdmin } = await load()

    rpcRespondsWith({ data: true, error: null, status: 200 })
    await expect(checkIsAdmin()).resolves.toBe(true)
    expect(rpc).toHaveBeenCalledWith('is_admin')
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal))

    rpcRespondsWith({ data: false, error: null, status: 200 })
    await expect(checkIsAdmin()).resolves.toBe(false)

    rpcRespondsWith({ data: null, error: { code: '42501' }, status: 403 })
    await expect(checkIsAdmin()).resolves.toBe(false)

    rpcRespondsWith({ data: null, error: { code: 'PGRST301' }, status: 401 })
    await expect(checkIsAdmin()).resolves.toBe(false)
  })

  it("AD-06: red, timeout, respuesta rara o falta de configuración → 'error'", async () => {
    const { checkIsAdmin } = await load()

    rpcRespondsWith({ data: null, error: { code: '' , message: 'Failed to fetch' }, status: 0 })
    await expect(checkIsAdmin()).resolves.toBe('error')

    abortSignal.mockRejectedValue(new DOMException('timeout', 'TimeoutError'))
    rpc.mockReturnValue({ abortSignal })
    await expect(checkIsAdmin()).resolves.toBe('error')

    rpcRespondsWith({ data: 'true', error: null, status: 200 })
    await expect(checkIsAdmin()).resolves.toBe('error')

    vi.stubEnv('VITE_SUPABASE_URL', '')
    const fresh = await load()
    await expect(fresh.checkIsAdmin()).resolves.toBe('error')
  })
})
