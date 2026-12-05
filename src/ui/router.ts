import { useSyncExternalStore } from 'react'

export const PATHS = { home: '/', privacy: '/privacidad', terms: '/terminos' } as const
export type Route = 'home' | 'privacy' | 'terms' | 'unknown'

const NAVIGATE_EVENT = 'app:navigate'

export function resolveRoute(pathname: string): Route {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (path === PATHS.home) return 'home'
  if (path === PATHS.privacy) return 'privacy'
  if (path === PATHS.terms) return 'terms'
  return 'unknown'
}

/** Navegación sin recargar la página (History API). */
export function navigate(path: string, { replace = false }: { replace?: boolean } = {}) {
  if (replace) window.history.replaceState({}, '', path)
  else window.history.pushState({}, '', path)
  window.dispatchEvent(new Event(NAVIGATE_EVENT))
}

function subscribe(onChange: () => void) {
  window.addEventListener('popstate', onChange)
  window.addEventListener(NAVIGATE_EVENT, onChange)
  return () => {
    window.removeEventListener('popstate', onChange)
    window.removeEventListener(NAVIGATE_EVENT, onChange)
  }
}

export function usePathname(): string {
  return useSyncExternalStore(subscribe, () => window.location.pathname)
}
