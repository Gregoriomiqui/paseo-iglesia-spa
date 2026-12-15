import { organization, PRIVACY_VERSION } from './organization'
import type { LegalDocument } from './types'

export const privacyPolicy: LegalDocument = {
  id: 'privacy',
  title: 'Política de Privacidad',
  version: PRIVACY_VERSION,
  effectiveDate: PRIVACY_VERSION,
  sections: [
    {
      id: 'responsable',
      heading: '1. Responsable del tratamiento',
      paragraphs: [
        `El responsable de tus datos personales es ${organization.legalName}, RUT ${organization.rut}, con domicilio en ${organization.address}.`,
        `Puedes escribirnos para cualquier consulta sobre privacidad a ${organization.privacyEmail}.`,
      ],
    },
    {
      id: 'datos',
      heading: '2. Datos que recogemos',
      paragraphs: ['Al inscribir a tu grupo familiar en el paseo recogemos los datos siguientes.'],
      items: [
        'De cada participante: nombre, apellido, RUT, sexo, edad y si requiere transporte.',
        'Del participante principal: correo electrónico y teléfono, que son obligatorios. En los participantes adicionales son opcionales: un participante adicional sin correo o teléfono se registra con los del participante principal, que se usan solo para contactarlo a él por ese participante.',
        'De quien hace el pago: el nombre de quien hizo la transferencia y la imagen del comprobante.',
        'Evidencia de tu aceptación: la versión de esta política y de los Términos y Condiciones que aceptaste, y la fecha y hora de la aceptación. No guardamos tu dirección IP.',
      ],
    },
    {
      id: 'finalidades',
      heading: '3. Para qué usamos tus datos',
      paragraphs: ['Usamos tus datos solo para estos fines, y no para otros sin pedirte antes una nueva autorización:'],
      items: [
        'Gestionar la inscripción y la logística del paseo, como los cupos y el transporte.',
        'Calcular y validar el pago, incluido el análisis automatizado del comprobante.',
        'Emitir y enviar la entrada digital con código QR al correo del participante principal.',
        'Mostrar el comprobante de la inscripción en la página que abre el código QR: el nombre, el RUT parcial, la edad, si usa el bus, el estado del pago y la asistencia de cada participante, y el teléfono del participante principal. Cualquiera que tenga el enlace o el código puede ver esa página, así que no lo compartas fuera de tu grupo.',
        'Contactar al participante principal por asuntos del paseo.',
        'Tomar y publicar fotografías y videos del paseo, solo porque lo autorizaste al inscribirte.',
      ],
    },
    {
      id: 'sensibles-menores',
      heading: '4. Datos sensibles y menores de edad',
      paragraphs: [
        'No te pedimos información sobre tus creencias. Que asistas al paseo no se usa para registrar ni inferir tus convicciones religiosas.',
        'Quien inscribe es siempre una persona mayor de edad. Al inscribir, declara contar con la autorización de las personas que incluye: de los menores a su cargo como madre, padre, tutor o cuidador legal, y de los demás adultos que inscribe. Los datos de menores se tratan solo para las finalidades de esta política.',
      ],
    },
    {
      id: 'destinatarios',
      heading: '5. Con quién compartimos tus datos',
      paragraphs: [
        'Para operar la inscripción usamos proveedores que reciben tus datos. No vendemos tus datos ni los cedemos para otros fines.',
      ],
      items: [
        'Make (plataforma de automatización): recibe toda la inscripción y la procesa.',
        'Google Sheets (Google Workspace): guarda el registro de las inscripciones.',
        'Supabase (base de datos): guarda las inscripciones y los asientos del bus, y entrega los datos del comprobante que muestra la página del código QR.',
        'Un proveedor de inteligencia artificial, Gemini (de Google), usado en la automatización: analiza la imagen del comprobante para validar el pago.',
        'Un proveedor de correo electrónico, Gmail (de Google): envía la entrada con el código QR.',
        'Google Fonts: al abrir esta página tu navegador descarga tipografías desde Google, que puede ver tu dirección IP técnica.',
      ],
    },
    {
      id: 'transferencia-conservacion',
      heading: '6. Transferencia internacional y conservación',
      paragraphs: [
        'Algunos de estos proveedores pueden almacenar o procesar datos fuera de Chile. Los elegimos entre servicios que ofrecen garantías de seguridad y confidencialidad.',
        `Conservamos tus datos durante ${organization.retentionDays} días (3 meses) contados desde el día del paseo. Después los eliminamos o anonimizamos.`,
      ],
    },
    {
      id: 'derechos',
      heading: '7. Tus derechos',
      paragraphs: [
        `Puedes ejercer tus derechos de acceso, rectificación, supresión, oposición, portabilidad y bloqueo escribiendo a ${organization.privacyEmail}. Responderemos dentro de los plazos que fija la ley.`,
        'Puedes retirar tu consentimiento en cualquier momento. Si lo haces, puede que no podamos mantener tu inscripción en el paseo.',
        'Si crees que no atendimos bien una solicitud, puedes reclamar ante la Agencia de Protección de Datos Personales.',
      ],
    },
    {
      id: 'cookies-seguridad',
      heading: '8. Cookies, datos de Google y seguridad',
      paragraphs: [
        'Esta página no usa cookies ni herramientas de analítica, y no guarda en tu navegador los datos que escribes en el formulario.',
        'La aplicación no solicita ni accede a datos de cuentas de Google de las personas que la usan: no hay inicio de sesión con Google. Los datos del formulario se tratan solo según esta política.',
        'Protegemos los datos con conexiones seguras (HTTPS) y limitamos quién puede ver la hoja de inscripciones. Ningún sistema es infalible, pero tomamos medidas razonables.',
      ],
    },
    {
      id: 'vigencia',
      heading: '9. Vigencia y cambios',
      paragraphs: [
        `Esta es la versión del ${PRIVACY_VERSION}. Si la cambiamos de forma importante, publicaremos la nueva versión aquí con su fecha, y las inscripciones ya hechas se rigen por la versión que aceptaste.`,
      ],
    },
  ],
}
