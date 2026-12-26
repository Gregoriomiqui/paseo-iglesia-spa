import { getSupabaseClient } from './supabaseClient'

const TIMEOUT_MS = 5_000

export type SignInResult = { kind: 'ok' } | { kind: 'invalid_credentials' } | { kind: 'error' }

type AuthError = { code?: string; status?: number }

/** Supabase marca las credenciales malas con `invalid_credentials`; versiones antiguas solo con `400` sin código. */
function isInvalidCredentials(error: AuthError): boolean {
  if (error.code) return error.code === 'invalid_credentials'
  return error.status === 400
}

/** Login con email y contraseña (SPEC-008 §4.2). Nunca lanza. */
export async function signIn(email: string, password: string): Promise<SignInResult> {
  const supabase = getSupabaseClient()
  if (!supabase) return { kind: 'error' }
  try {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (!error) return { kind: 'ok' }
    return isInvalidCredentials(error) ? { kind: 'invalid_credentials' } : { kind: 'error' }
  } catch {
    return { kind: 'error' }
  }
}

/** Borra la sesión local; los errores del servidor se ignoran. */
export async function signOut(): Promise<void> {
  try {
    await getSupabaseClient()?.auth.signOut({ scope: 'local' })
  } catch {
    // La sesión local se borra igual.
  }
}

async function currentSession() {
  try {
    const { data } = (await getSupabaseClient()?.auth.getSession()) ?? { data: { session: null } }
    return data.session
  } catch {
    return null
  }
}

/** Access token vigente (supabase-js lo renueva si caducó); `null` si no hay sesión o falta configuración. */
export async function getAccessToken(): Promise<string | null> {
  return (await currentSession())?.access_token ?? null
}

/** Email de la sesión actual, o `null`. */
export async function getSessionEmail(): Promise<string | null> {
  return (await currentSession())?.user.email ?? null
}

/** Eventos que no cambian quién está conectado: el hook ya lee la sesión al montar. */
const IGNORED_EVENTS = new Set(['INITIAL_SESSION', 'TOKEN_REFRESHED'])

/** Avisa de login, logout y cambios de usuario. Devuelve la función para desuscribirse. */
export function onAuthChange(callback: () => void): () => void {
  const supabase = getSupabaseClient()
  if (!supabase) return () => {}
  const { data } = supabase.auth.onAuthStateChange((event) => {
    if (!IGNORED_EVENTS.has(event)) callback()
  })
  return () => data.subscription.unsubscribe()
}

/** `true`/`false` según la RPC `is_admin`; `'error'` si no se pudo consultar. Nunca lanza. */
export async function checkIsAdmin(): Promise<boolean | 'error'> {
  const supabase = getSupabaseClient()
  if (!supabase) return 'error'
  try {
    const { data, error, status } = await supabase.rpc('is_admin').abortSignal(AbortSignal.timeout(TIMEOUT_MS))
    if (error) return error.code === '42501' || status === 401 ? false : 'error'
    return typeof data === 'boolean' ? data : 'error'
  } catch {
    return 'error'
  }
}
