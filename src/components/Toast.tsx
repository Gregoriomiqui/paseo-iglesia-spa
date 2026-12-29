import { useEffect } from 'react'

const TOAST_MS = 4_000

/** Aviso de éxito que desaparece solo (SPEC-010 §5.4). Para otro aviso, cambiar la `key`. */
export function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDone, TOAST_MS)
    return () => clearTimeout(timer)
  }, [onDone])

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-4 z-10 mx-auto max-w-sm rounded-2xl bg-ink px-5 py-4 text-center font-bold text-white shadow-lg"
    >
      {message}
    </div>
  )
}
