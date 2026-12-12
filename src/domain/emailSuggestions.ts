export const DEFAULT_EMAIL_DOMAINS: readonly string[] = [
  'gmail.com',
  'hotmail.com',
  'outlook.com',
  'yahoo.com',
  'icloud.com',
  'live.com',
]

/**
 * Sugerencias de correo a partir del texto después del `@`.
 * No distingue mayúsculas; conserva la parte local tal como se escribió.
 */
export function getEmailSuggestions(input: string, domains: readonly string[] = DEFAULT_EMAIL_DOMAINS): string[] {
  const at = input.indexOf('@')
  if (at === -1) return []

  const local = input.slice(0, at)
  const typed = input.slice(at + 1).toLowerCase()
  if (domains.some((d) => d.toLowerCase() === typed)) return []

  return domains.filter((d) => d.toLowerCase().startsWith(typed)).map((d) => `${local}@${d}`)
}

/** Distancia de edición con transposiciones (Damerau-Levenshtein, variante OSA). */
function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
      }
    }
  }
  return d[a.length][b.length]
}

/** Distancia máxima para sugerir una corrección. */
const MAX_TYPO_DISTANCE = 2

/**
 * "¿Quisiste decir…?": si el dominio escrito no está en la lista pero está a distancia ≤ 2
 * del dominio más cercano (sin empate), devuelve el correo corregido. Si no, `null`.
 */
export function getEmailTypoSuggestion(email: string, domains: readonly string[] = DEFAULT_EMAIL_DOMAINS): string | null {
  const at = email.lastIndexOf('@')
  if (at <= 0) return null
  const local = email.slice(0, at)
  const typed = email.slice(at + 1).trim().toLowerCase()
  if (!typed || domains.some((d) => d.toLowerCase() === typed)) return null

  let best: string | null = null
  let bestDistance = Infinity
  let tie = false
  for (const domain of domains) {
    const distance = editDistance(typed, domain.toLowerCase())
    if (distance < bestDistance) {
      best = domain
      bestDistance = distance
      tie = false
    } else if (distance === bestDistance) {
      tie = true
    }
  }
  if (best === null || tie || bestDistance > MAX_TYPO_DISTANCE) return null
  return `${local}@${best}`
}
