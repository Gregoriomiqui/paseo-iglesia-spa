import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | null = null

/**
 * Cliente único con la key publicable. Guarda y renueva la sesión de admin (SPEC-008 §4.1); sin sesión,
 * las peticiones salen como `anon`. `null` si falta una variable (SPEC-006 §4, SPEC-007 §5.1).
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (client) return client
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return null
  client = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } })
  return client
}
