/** Etiqueta de dominio: sin espacios, `@` ni puntos, y sin guion al inicio ni al final. */
const LABEL = '[^\\s@.-](?:[^\\s@.]*[^\\s@.-])?'

/** usuario@dominio.ext: sin espacios, un solo @ y un dominio superior de al menos 2 letras. */
const EMAIL_SHAPE = new RegExp(`^[^\\s@]+@(?:${LABEL}\\.)+[A-Za-z]{2,}$`)

export function validateEmail(email: string): boolean {
  return EMAIL_SHAPE.test(email)
}
