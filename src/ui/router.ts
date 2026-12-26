import { useSyncExternalStore } from 'react'

export const PATHS = {
  home: '/',
  privacy: '/privacidad',
  terms: '/terminos',
  admin: '/admin',
  registration: (id: string) => `/inscripcion/${encodeURIComponent(id)}`,
} as const

export type RouteName = 'home' | 'privacy' | 'terms' | 'registration' | 'admin' | 'unknown'
export interface Route {
  name: RouteName
  /** Solo en `registration`: el segmento decodificado ('' si no se pudo decodificar). */
  registrationId?: string
}

const NAVIGATE_EVENT = 'app:navigate'
const REGISTRATION = /^\/inscripcion\/([^/]+)$/

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return ''
  }
}

export function resolveRoute(pathname: string): Route {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (path === PATHS.home) return { name: 'home' }
  if (path === PATHS.privacy) return { name: 'privacy' }
  if (path === PATHS.terms) return { name: 'terms' }
  if (path === PATHS.admin) return { name: 'admin' }
  const registration = REGISTRATION.exec(path)
  if (registration) return { name: 'registration', registrationId: decodeSegment(registration[1]) }
  return { name: 'unknown' }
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
