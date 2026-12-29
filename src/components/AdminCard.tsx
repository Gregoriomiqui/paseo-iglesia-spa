import type { ReactNode } from 'react'

export type Message = { tone: 'status' | 'alert'; text: string }

/** Éxito con `role="status"`, error con `role="alert"` (SPEC-008 §6.4). */
export function ResultMessage({ message }: { message: Message | null }) {
  if (!message) return null
  return message.tone === 'status' ? (
    <p role="status" className="font-bold text-brand">
      {message.text}
    </p>
  ) : (
    <p role="alert" className="font-bold text-error">
      {message.text}
    </p>
  )
}

/** Tarjeta del menú de administración: una región con su título. */
export function Card({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-2xl border border-line bg-white p-5 sm:p-6">
      <h2 id={id} className="font-display text-xl font-bold text-ink">
        {title}
      </h2>
      <div className="mt-4 flex flex-col gap-4">{children}</div>
    </section>
  )
}
