import { useEffect, useRef, useState, type FormEvent } from 'react'
import { signIn } from '../infra/adminAuth'
import { inputClass, primaryButton } from '../ui/styles'
import { Field } from './Field'

const FAILURE_MESSAGES = {
  invalid_credentials: 'Email o contraseña incorrectos.',
  error: 'No pudimos conectar. Intenta de nuevo.',
} as const

interface FieldErrors {
  email?: string
  password?: string
}

/** Login de administración (SPEC-008 §6.3). Tras un `ok`, `useAdminSession` cambia de estado y desmonta esta vista. */
export function AdminLoginPage({ expired }: { expired: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [failure, setFailure] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const inFlight = useRef(false)
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    emailRef.current?.focus()
  }, [])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current) return
    const nextErrors: FieldErrors = {
      email: email.trim() ? undefined : 'Ingresa tu email',
      password: password ? undefined : 'Ingresa tu contraseña',
    }
    setErrors(nextErrors)
    if (nextErrors.email || nextErrors.password) return

    inFlight.current = true
    setSubmitting(true)
    setFailure(null)
    const result = await signIn(email, password)
    if (result.kind === 'ok') return
    inFlight.current = false
    setSubmitting(false)
    setFailure(FAILURE_MESSAGES[result.kind])
    setPassword('')
    passwordRef.current?.focus()
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="mt-6 flex max-w-md flex-col gap-5">
      {expired && (
        <p role="status" className="rounded-lg border-2 border-ocean bg-white px-4 py-3 font-bold text-ocean">
          Tu sesión expiró. Ingresa de nuevo.
        </p>
      )}
      <Field id="admin-email" label="Email" error={errors.email}>
        {(a11y) => (
          <input
            {...a11y}
            ref={emailRef}
            type="email"
            autoComplete="username"
            className={inputClass}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        )}
      </Field>
      <Field id="admin-password" label="Contraseña" error={errors.password}>
        {(a11y) => (
          <input
            {...a11y}
            ref={passwordRef}
            type="password"
            autoComplete="current-password"
            className={inputClass}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
      </Field>
      {failure && (
        <p role="alert" className="font-bold text-error">
          {failure}
        </p>
      )}
      <button type="submit" className={`${primaryButton} self-start`} disabled={submitting}>
        {submitting ? 'Ingresando…' : 'Ingresar'}
      </button>
    </form>
  )
}
