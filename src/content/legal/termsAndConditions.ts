import { FARE_ADULT, FARE_CHILD, FARE_FREE } from '../../domain/fares'
import { MAX_PARTICIPANTS, MIN_PRINCIPAL_AGE } from '../../domain/participant'
import { BUS_CAPACITY } from '../../domain/transport'
import { MAX_VOUCHER_BYTES } from '../../domain/voucher'
import { formatCLP } from '../../ui/format'
import { TRANSPORT_RULES } from '../transportRules'
import { bankAccount, organization, TERMS_VERSION } from './organization'
import type { LegalDocument } from './types'

const voucherMb = MAX_VOUCHER_BYTES / 1024 / 1024

export const termsAndConditions: LegalDocument = {
  id: 'terms',
  title: 'Términos y Condiciones',
  version: TERMS_VERSION,
  effectiveDate: TERMS_VERSION,
  sections: [
    {
      id: 'objeto',
      heading: '1. Objeto y aceptación',
      paragraphs: [
        `Este servicio permite inscribir a un grupo familiar en el paseo de ${organization.legalName}. Al enviar la inscripción aceptas estos Términos y Condiciones.`,
        'El tratamiento de tus datos se rige por la Política de Privacidad.',
      ],
    },
    {
      id: 'quien-puede-inscribirse',
      heading: '2. Quién puede inscribirse',
      paragraphs: [
        `La inscripción la hace una persona mayor de edad (${MIN_PRINCIPAL_AGE} años o más), que actúa como participante principal. Cada inscripción admite hasta ${MAX_PARTICIPANTS} participantes, incluido el principal.`,
        'Los menores de edad no pueden asistir solos: deben ir con un adulto responsable, y el participante principal siempre es un adulto.',
        'Declaras que los datos que entregas son verdaderos y completos, y que cuentas con la autorización de las personas que inscribes. Respecto de los menores, declaras ser madre, padre, tutor o cuidador legal.',
        'El participante principal es el único contacto: recibe toda la comunicación, incluida la entrada digital.',
      ],
    },
    {
      id: 'tarifas',
      heading: '3. Tarifas y cálculo del monto',
      paragraphs: [
        `La tarifa depende de la edad de cada participante: de 0 a 5 años ${formatCLP(FARE_FREE)} (no pagan), de 6 a 10 años ${formatCLP(FARE_CHILD)} y de 11 años en adelante ${formatCLP(FARE_ADULT)}.`,
        'La aplicación calcula el total con la edad que declaras al inscribirte. Si la edad declarada fuera inexacta y el monto resultara menor al que correspondía, la organización puede pedir la diferencia o no permitir el ingreso hasta regularizarla.',
      ],
    },
    {
      id: 'pago',
      heading: '4. Pago y comprobante',
      paragraphs: [
        `El pago se hace por transferencia bancaria, fuera de esta aplicación, a la cuenta que se indica al final de esta sección. Después debes adjuntar el comprobante de la transferencia como imagen PNG, JPG o JPEG de hasta ${voucherMb} MB, en el que se vean el monto, la fecha y la cuenta de destino.`,
        'Al enviar la inscripción queda recibida, no confirmada: se confirma cuando se valida el pago. La aplicación no te informa el estado de esa validación.',
        'El pago se valida con apoyo de herramientas automatizadas. La organización puede pedirte información adicional o rechazar un comprobante ilegible, adulterado o que no corresponda.',
        'Mientras no se valide el pago no se emite la entrada.',
        'Datos de la cuenta para la transferencia:',
      ],
      items: [
        `Titular: ${bankAccount.holderName}`,
        `RUT: ${bankAccount.holderRut}`,
        `Banco: ${bankAccount.bankName}`,
        `Tipo de cuenta: ${bankAccount.accountType}`,
        `Número de cuenta: ${bankAccount.accountNumber}`,
        `Correo: ${bankAccount.email}`,
      ],
    },
    {
      id: 'entrada-qr',
      heading: '5. Entrada digital con código QR',
      paragraphs: [
        'Una vez validado el pago, enviamos la entrada con un código QR al correo del participante principal. El código corresponde al grupo inscrito y debes presentarlo el día del paseo.',
        'Eres responsable de escribir bien tu correo y de revisar la carpeta de spam. La organización no responde por correos mal escritos.',
      ],
    },
    {
      id: 'transporte',
      heading: '6. Transporte',
      paragraphs: [
        `Los cupos de transporte son limitados: el bus de acercamiento tiene un límite de ${BUS_CAPACITY} personas. La tesorería de la iglesia los anunciará en la iglesia; para más información consulta con ella o escribe a ${organization.privacyEmail}. Pedir transporte al inscribirte no garantiza un cupo.`,
        'Estas son las condiciones de los buses de acercamiento:',
      ],
      items: TRANSPORT_RULES,
    },
    {
      id: 'cambios-devoluciones',
      heading: '7. Cambios, cancelaciones y devoluciones',
      paragraphs: [
        `Para modificar datos de un participante, cancelar una inscripción o consultar por una devolución, debes contactar a la tesorería de la iglesia escribiendo a ${organization.privacyEmail}.`,
        'Cada solicitud se revisa por separado. Esta aplicación no promete devoluciones automáticas.',
      ],
    },
    {
      id: 'responsabilidad',
      heading: '8. Responsabilidad de los asistentes',
      paragraphs: [
        'Cada adulto responde por su comportamiento y por el de los menores a su cargo, a quienes debe acompañar durante todo el paseo.',
        'La organización no responde por objetos personales perdidos y se reserva el derecho de admisión ante conductas que pongan en riesgo a otras personas. Nada de esto limita las responsabilidades que la ley no permite excluir.',
      ],
    },
    {
      id: 'fotografias',
      heading: '9. Fotografías y videos',
      paragraphs: [
        'Durante el paseo la iglesia puede tomar fotografías y videos en los que aparezcan los asistentes, para difundir sus actividades.',
        `Al inscribirte autorizas ese uso respecto de ti y de las personas que inscribes. Si quieres que retiremos una imagen donde aparezcas tú o un menor a tu cargo, escribe a ${organization.privacyEmail}.`,
        'Esta autorización se pide en una casilla aparte, distinta de la aceptación de estos términos.',
      ],
    },
    {
      id: 'propiedad-uso',
      heading: '10. Uso de la aplicación y propiedad intelectual',
      paragraphs: [
        'El contenido y la identidad visual de esta aplicación pertenecen a la organización. Úsala solo para inscribirte al paseo y no intentes alterar su funcionamiento ni el de los sistemas que la sustentan.',
      ],
    },
    {
      id: 'modificaciones-contacto',
      heading: '11. Modificaciones, ley aplicable y contacto',
      paragraphs: [
        `Podemos modificar estos términos. Las inscripciones ya hechas se rigen por la versión que aceptaste (${TERMS_VERSION} es la vigente).`,
        `Se aplica la ley chilena y los tribunales competentes del domicilio de la organización (${organization.address}). Para consultas escribe a ${organization.privacyEmail}.`,
      ],
    },
  ],
}
