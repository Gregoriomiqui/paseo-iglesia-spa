/** Datos del responsable del tratamiento. Se usan en los documentos legales; no se escriben a mano en los textos. */
export const organization = {
  legalName: 'Iglesia Alianza Cristiana y Misionera de La Florida',
  rut: '65167955-9',
  address: 'Av. Vicuña Mackenna 8866, La Florida, Santiago, Chile',
  /** Canal de contacto: privacidad, consultas, cambios y devoluciones (tesorería). */
  privacyEmail: 'tesoreriacymlaflorida@gmail.com',
  /** Días de conservación contados desde el día del paseo (3 meses). */
  retentionDays: 90,
}

/** Cuenta a la que se transfiere el pago (SPEC-005 §2.2). Titular, RUT y correo son los de la organización. */
export const bankAccount = {
  bankName: 'Banco de Chile',
  accountType: 'Cuenta Corriente',
  accountNumber: '0240-2264-503',
  holderName: organization.legalName,
  holderRut: organization.rut,
  email: organization.privacyEmail,
}

/** Fecha de publicación de la versión vigente de la Política de Privacidad. */
export const PRIVACY_VERSION = '2026-12-15'

/** Fecha de publicación de la versión vigente de los Términos y Condiciones (SPEC-004 §4). */
export const TERMS_VERSION = '2026-12-11'
