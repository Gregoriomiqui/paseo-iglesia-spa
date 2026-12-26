import { useCallback, useEffect, useRef, useState } from 'react'
import { checkIsAdmin, getSessionEmail, onAuthChange, signOut as signOutFromSupabase } from '../infra/adminAuth'

export type AdminSession =
  | { status: 'loading' }
  | { status: 'signed_out'; expired: boolean }
  /** Hoy no se alcanza (toda cuenta es admin, SPEC-008 §2.1); queda por si `is_admin()` cambia. */
  | { status: 'not_admin'; email: string }
  | { status: 'admin'; email: string }
  | { status: 'error' }

/**
 * Estado de la sesión de administración (SPEC-008 §6.1). Cada página que lo usa tiene su propia
 * copia; todas se enteran de los login y logout por `onAuthChange`.
 */
export function useAdminSession(): {
  session: AdminSession
  retry: () => void
  signOut: (options?: { expired?: boolean }) => Promise<void>
} {
  const [session, setSession] = useState<AdminSession>({ status: 'loading' })
  /** Se mantiene hasta el próximo login: el SIGNED_OUT que emite supabase-js no debe borrarlo. */
  const expired = useRef(false)
  /** Solo la consulta más reciente puede actualizar el estado. */
  const latest = useRef(0)

  /** Descarta las consultas en curso (al desmontar o al cerrar sesión). */
  const discardPending = useCallback(() => {
    latest.current++
  }, [])

  const load = useCallback(async () => {
    const request = ++latest.current
    const email = await getSessionEmail()
    if (request !== latest.current) return
    if (!email) {
      setSession({ status: 'signed_out', expired: expired.current })
      return
    }
    expired.current = false
    const isAdmin = await checkIsAdmin()
    if (request !== latest.current) return
    if (isAdmin === 'error') setSession({ status: 'error' })
    else setSession(isAdmin ? { status: 'admin', email } : { status: 'not_admin', email })
  }, [])

  useEffect(() => {
    void load()
    const unsubscribe = onAuthChange(() => void load())
    return () => {
      discardPending()
      unsubscribe()
    }
  }, [load, discardPending])

  const retry = useCallback(() => {
    setSession({ status: 'loading' })
    void load()
  }, [load])

  const signOut = useCallback(async (options: { expired?: boolean } = {}) => {
    expired.current = options.expired ?? false
    discardPending()
    await signOutFromSupabase()
    setSession({ status: 'signed_out', expired: expired.current })
  }, [discardPending])

  return { session, retry, signOut }
}
