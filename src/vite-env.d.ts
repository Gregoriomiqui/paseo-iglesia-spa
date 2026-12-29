/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MAKE_WEBHOOK_URL?: string
  readonly VITE_MAKE_API_KEY?: string
  readonly VITE_MAKE_APPROVE_URL?: string
  readonly VITE_MAKE_RESEND_URL?: string
  readonly VITE_MAKE_EXEMPT_URL?: string
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
