import { useEffect } from 'react'
import { primaryButton, secondaryButton } from '../ui/styles'
import { AdminLoginPage } from './AdminLoginPage'
import { AdminMenu } from './AdminMenu'
import { useAdminSession } from './useAdminSession'

/** Página `/admin` (SPEC-008 §6.2). No hay enlace a ella desde el sitio público. */
export function AdminPage() {
  const { session, retry, signOut } = useAdminSession()

  useEffect(() => {
    const previous = window.document.title
    window.document.title = 'Administración · Paseo Iglesia ACyM La Florida'
    window.scrollTo?.(0, 0)
    return () => {
      window.document.title = previous
    }
  }, [])

  return (
    <main className="max-w-3xl" aria-busy={session.status === 'loading'}>
      <div className="flex items-center gap-4">
        <img src="/logo.png" alt="" width={320} height={311} className="size-14 shrink-0 object-contain sm:size-16" />
        <h1 className="font-display text-3xl font-bold tracking-tight text-balance sm:text-4xl">Administración</h1>
      </div>

      {session.status === 'loading' && (
        <div role="status" className="mt-6 flex items-center gap-3 text-muted">
          <div
            aria-hidden="true"
            className="size-6 shrink-0 rounded-full border-3 border-brand/20 border-t-brand motion-safe:animate-spin"
          />
          <p>Cargando…</p>
        </div>
      )}

      {session.status === 'signed_out' && <AdminLoginPage expired={session.expired} />}

      {session.status === 'not_admin' && (
        <div className="mt-6 flex flex-col items-start gap-4">
          <p className="text-lg text-ink">Esta cuenta ({session.email}) no tiene permisos de administración.</p>
          <button type="button" className={secondaryButton} onClick={() => void signOut()}>
            Cerrar sesión
          </button>
        </div>
      )}

      {session.status === 'error' && (
        <div className="mt-6 flex flex-col items-start gap-4">
          <p role="alert" className="text-lg font-bold text-error">
            No pudimos verificar tu sesión.
          </p>
          <button type="button" className={primaryButton} onClick={retry}>
            Reintentar
          </button>
        </div>
      )}

      {session.status === 'admin' && (
        <AdminMenu email={session.email} onSignOut={(options) => void signOut(options)} />
      )}
    </main>
  )
}
