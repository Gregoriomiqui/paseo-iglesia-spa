import { useEffect, useRef, useState } from 'react'
import { bankAccount } from '../content/legal/organization'
import { formatCLP } from '../ui/format'
import { secondaryButton } from '../ui/styles'

interface BankTransferDetailsProps {
  total: number
}

interface Row {
  key: string
  label: string
  value: string
  /** Texto que se copia; si falta, no hay botón "Copiar". */
  copy?: string
  /** Nombre del dato en el botón y en el aviso: "Copiar {copyName}", "{Copy name} copiado". */
  copyName?: string
  numeric?: boolean
}

/** Cuánto dura el "Copiado" en el botón. */
const COPIED_FEEDBACK_MS = 2000

const copyButton =
  'inline-flex min-h-11 shrink-0 items-center rounded-full border border-brand px-4 text-sm font-bold text-brand ' +
  'hover:bg-brand/5 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand'

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** Datos de la cuenta para transferir, con botón "Copiar" (SPEC-005 §2.3). */
export function BankTransferDetails({ total }: BankTransferDetailsProps) {
  const rows: Row[] = [
    { key: 'holderName', label: 'Titular', value: bankAccount.holderName, copy: bankAccount.holderName, copyName: 'titular' },
    { key: 'holderRut', label: 'RUT', value: bankAccount.holderRut, copy: bankAccount.holderRut, copyName: 'RUT', numeric: true },
    { key: 'bankName', label: 'Banco', value: bankAccount.bankName },
    { key: 'accountType', label: 'Tipo de cuenta', value: bankAccount.accountType },
    {
      key: 'accountNumber',
      label: 'Número de cuenta',
      value: bankAccount.accountNumber,
      copy: bankAccount.accountNumber.replace(/\D/g, ''),
      copyName: 'número de cuenta',
      numeric: true,
    },
    { key: 'email', label: 'Correo', value: bankAccount.email, copy: bankAccount.email, copyName: 'correo' },
    { key: 'amount', label: 'Monto', value: formatCLP(total), copy: String(total), copyName: 'monto', numeric: true },
  ]
  const allText = rows.map((row) => `${row.label}: ${row.value}`).join('\n')

  const [copied, setCopied] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const valueRefs = useRef<Record<string, HTMLElement | null>>({})
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  async function copy(key: string, text: string, successMessage: string) {
    clearTimeout(timer.current)
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Portapapeles no disponible')
      await navigator.clipboard.writeText(text)
      setCopied(key)
      setAnnouncement(successMessage)
      timer.current = setTimeout(() => setCopied(null), COPIED_FEEDBACK_MS)
    } catch {
      setCopied(null)
      const node = valueRefs.current[key]
      if (node) window.getSelection()?.selectAllChildren(node)
      setAnnouncement('No pudimos copiar. Mantén presionado para copiar el dato.')
    }
  }

  return (
    <section aria-labelledby="bank-title" className="rounded-2xl border border-line bg-white px-5 py-5 sm:px-7">
      <h3 id="bank-title" className="font-display text-lg font-bold">
        Datos para la transferencia
      </h3>
      <dl className="mt-3 flex flex-col divide-y divide-line">
        {rows.map((row) => (
          <div key={row.key} className="flex items-center justify-between gap-4 py-2.5">
            <div className="min-w-0">
              <dt className="text-sm text-muted">{row.label}</dt>
              <dd
                ref={(node) => {
                  valueRefs.current[row.key] = node
                }}
                className={
                  'font-bold [overflow-wrap:anywhere] ' + (row.numeric ? 'font-display tabular-nums' : '')
                }
              >
                {row.value}
              </dd>
            </div>
            {row.copy !== undefined && (
              <button
                type="button"
                aria-label={`Copiar ${row.copyName}`}
                className={copyButton}
                onClick={() => copy(row.key, row.copy!, `${capitalize(row.copyName!)} copiado`)}
              >
                {copied === row.key ? 'Copiado' : 'Copiar'}
              </button>
            )}
          </div>
        ))}
      </dl>
      <button
        type="button"
        className={`${secondaryButton} mt-4 w-full sm:w-auto`}
        onClick={() => copy('all', allText, 'Datos de la cuenta copiados')}
      >
        {copied === 'all' ? 'Datos copiados' : 'Copiar todos los datos'}
      </button>
      <p role="status" className="mt-2 min-h-5 text-sm text-muted">
        {announcement}
      </p>
    </section>
  )
}
