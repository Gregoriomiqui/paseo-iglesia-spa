# SPEC-003: Política de Privacidad y Consentimiento

* **Estado:** Borrador para revisión (SDD), v1
* **Capa:** Contenido (`src/content/legal/`), dominio (`src/domain/consent.ts`) y presentación (React + Tailwind)
* **Dependencias:** `SPEC-001` (tipos y `buildMakePayload`), `SPEC-002` (`PaymentStep`, contrato con Make)
* **Relacionado:** `SPEC-004` (Términos y Condiciones). Este spec define el **mecanismo común** (visor, enlaces, consentimiento, versionado) que SPEC-004 reutiliza.
* **Metodología:** TDD (Vitest + React Testing Library)

> **Aviso:** el texto legal final debe ser revisado por la persona responsable de la iglesia y, idealmente, por un asesor legal. Este spec fija **qué debe decir y cómo se comporta**, no reemplaza esa revisión.

## 1. Objetivo y Alcance

La SPA recoge datos personales de hasta 5 personas por inscripción (incluidos **menores de edad**), el RUT de cada una y una imagen de comprobante de pago. Esos datos se envían a terceros (Make, Google Sheets, un proveedor de IA y un proveedor de correo). Este módulo:

1. Publica una **Política de Privacidad** accesible desde toda la aplicación y en una **URL pública y estable** (`/privacidad`), que es lo que Google exige para verificar una aplicación web (pantalla de consentimiento OAuth en Google Cloud).
2. Obtiene y **registra el consentimiento** del participante principal antes de enviar la inscripción.
3. Define el mecanismo de visualización y versionado compartido con los Términos y Condiciones.

**Requisitos de Google (a verificar en la consola):** la URL debe ser pública, servirse por HTTPS en el **mismo dominio** de la aplicación, devolver `200` sin login y mostrar el documento completo sin depender de un diálogo. Además, la política debe estar enlazada desde la página de inicio. Si la app usa datos de Google (por ejemplo, Google Sheets con OAuth propio), la política debe describir qué datos de Google se acceden, para qué y que no se usan para otros fines.

**Fuera de alcance:** banner de cookies (la SPA no usa cookies ni analítica; ver §3.8), gestión automatizada de solicitudes de derechos (se atienden por correo, ver §3.7) y el procedimiento interno de borrado en Google Sheets.

## 2. Marco normativo (referencia, a validar)

* **Ley N° 19.628** sobre protección de la vida privada, vigente hoy.
* **Ley N° 21.719**, que la reemplaza y crea la Agencia de Protección de Datos Personales. Entra en vigencia el **1 de diciembre de 2026**, así que desde esa fecha el texto debe estar conforme a la ley nueva (verificar la fecha con un asesor).
* Puntos de la ley nueva que condicionan el diseño:
  * El consentimiento debe ser **libre, informado y específico**, y debe poder acreditarse. Por eso se guarda evidencia (§5).
  * Los datos de **niños, niñas y adolescentes** tienen protección reforzada y requieren autorización de quien ejerce su cuidado personal.
  * Los datos sobre **convicciones religiosas** son datos sensibles. La SPA no los pide, pero inscribirse en un paseo de iglesia puede dejarlos implícitos. La política debe reconocerlo y limitar el uso (§3.4).
  * Hay derechos de acceso, rectificación, supresión, oposición, portabilidad y bloqueo.

## 3. Contenido de la Política de Privacidad

La política es un documento estructurado (§4.1) con las secciones siguientes, en este orden. Todos los datos de la organización salen de `organization.ts` (§4.2) y nunca se escriben a mano dentro del texto.

### 3.1. Responsable del tratamiento

Nombre de la organización, RUT, domicilio y correo de contacto de privacidad.

### 3.2. Datos que se recogen

| Dato | De quién | Obligatorio |
| --- | --- | --- |
| Nombre, apellido, RUT, sexo, edad | Cada participante | Sí |
| Requerimiento de transporte | Cada participante | Sí |
| Correo electrónico y teléfono | Principal | Sí |
| Correo electrónico y teléfono | Adicionales | No |
| Nombre de quien hizo la transferencia | Quien paga | Sí |
| Imagen del voucher de pago | Quien paga | Sí |
| Evidencia del consentimiento (§5) | Principal | Sí |

Debe explicar que, si un adicional no tiene correo o teléfono, se registra con los del participante principal (SPEC-001 §5), y que esos datos se usan solo para contactar al principal por ese participante.

Debe advertir que el **voucher puede mostrar datos bancarios** (nombre, número de cuenta, RUT del titular) y recomendar cubrir lo que no corresponda al pago.

### 3.3. Finalidades

Solo estas, y ninguna otra sin un nuevo consentimiento:

1. Gestionar la inscripción y la logística del paseo (cupos, transporte).
2. Calcular y **validar el pago**, incluido el análisis automatizado del voucher.
3. Emitir y enviar la entrada digital con código QR al correo del principal.
3. bis. Mostrar el comprobante de la inscripción en la página que abre el código QR (SPEC-007 §6.4): nombre, RUT parcial, edad, transporte, estado del pago y asistencia de cada participante, y el teléfono del principal. Se advierte que cualquiera con el enlace puede verla.
4. Contactar al principal por asuntos del paseo.
5. Tomar y publicar fotografías y videos del paseo, solo con la autorización de la tercera casilla (§6).

**Sin** fines de marketing, perfilamiento, venta o cesión comercial.

### 3.4. Datos sensibles y menores

* La iglesia **no solicita** información sobre creencias. Se declara que la mera asistencia al paseo no se usa para inferir ni registrar convicciones religiosas.
* El participante principal declara contar con la autorización de las personas que inscribe: de los **menores a su cargo** como madre, padre, tutor o cuidador legal, y de los **adultos** que incluya. El texto debe decirlo con claridad (se aprueba con el checkbox de §6).

### 3.5. Destinatarios y encargados

Lista de terceros que reciben datos, con su rol. Proveedores confirmados por la iglesia: Gemini y Gmail.

| Tercero | Para qué | Datos |
| --- | --- | --- |
| Make (automatización) | Recibe y orquesta la inscripción | Todos |
| Google Sheets / Google Workspace | Registro de inscripciones | Todos menos la imagen, salvo que se guarde |
| Supabase (base de datos) | Guarda las inscripciones y los asientos del bus; entrega los datos de la página del QR (SPEC-006, SPEC-007) | Datos de los participantes, sin la imagen del voucher |
| Gemini (Google), proveedor de IA que valida el voucher | Validar el pago | Imagen del voucher |
| Gmail (Google), proveedor de correo | Enviar la entrada con QR | Correo y datos del QR |
| Google Fonts | Carga de tipografías al abrir la página | Dirección IP técnica del visitante |

No se venden datos ni se ceden a otros fines.

### 3.6. Transferencia internacional y conservación

* Los terceros pueden almacenar datos fuera de Chile. Debe decirlo e identificar las garantías que ofrecen, según corresponda.
* **Plazo de conservación:** definido en `organization.ts` (`retentionDays`) y contado desde el día del paseo. Al vencer, los datos se eliminan o anonimizan. La iglesia definió **3 meses (90 días)**.

### 3.7. Derechos de las personas titulares

Acceso, rectificación, supresión, oposición, portabilidad y bloqueo. Se ejercen escribiendo al correo de privacidad, con el plazo de respuesta que fije la ley. Debe indicar el derecho a reclamar ante la autoridad de control (Agencia de Protección de Datos Personales) y el de **retirar el consentimiento**, con la salvedad de que retirarlo puede impedir participar en el paseo.

### 3.8. Cookies, almacenamiento local y seguridad

* **Datos de Google:** la aplicación **no solicita ni accede a datos de cuentas de Google** de las personas usuarias (no hay inicio de sesión con Google ni *scopes* de OAuth). La política lo declara de forma expresa. Los datos que la persona escribe en el formulario se tratan según esta política y no se combinan con datos de Google.
* La SPA **no usa cookies ni herramientas de analítica**, y no guarda los datos del formulario en `localStorage`. Si eso cambia, este spec y el texto deben actualizarse antes.
* Medidas de seguridad: transporte por HTTPS y acceso restringido a la hoja de cálculo. Sin prometer garantías absolutas.

### 3.9. Vigencia y cambios

Fecha de la versión vigente (`version` y `effectiveDate`, §4.2) y cómo se avisará de cambios sustanciales.

## 4. Arquitectura

La capa de contenido es nueva y se mantiene separada del dominio y de los componentes. Los imports siguen apuntando hacia abajo (components → infra → domain), y `content` no importa de `components`.

```
src/content/legal/
  organization.ts      # datos del responsable (§4.2)
  privacyPolicy.ts     # LegalDocument de la política
  termsAndConditions.ts# LegalDocument de SPEC-004
  types.ts             # LegalDocument, LegalSection
src/domain/
  consent.ts           # validateConsent, buildConsentRecord (§5)
src/components/
  LegalDocumentView.tsx   # renderiza un LegalDocument
  LegalPage.tsx           # página completa de un documento (ruta pública)
  LegalDialog.tsx         # <dialog> modal, atajo desde el formulario
  LegalLinks.tsx          # enlaces "Política de Privacidad" y "Términos"
  ConsentFields.tsx       # los 3 checkboxes del paso de pago
  SiteFooter.tsx          # pie con los enlaces
src/ui/
  router.ts               # ruteo mínimo por pathname (§4.5)
```

### 4.1. Modelo del documento (`src/content/legal/types.ts`)

```ts
export type LegalDocumentId = 'privacy' | 'terms'

export interface LegalSection {
  id: string          // slug estable, se usa como ancla
  heading: string
  paragraphs: string[]
  items?: string[]    // lista con viñetas opcional
}

export interface LegalDocument {
  id: LegalDocumentId
  title: string
  version: string        // 'AAAA-MM-DD', fecha de la versión
  effectiveDate: string  // ISO
  sections: LegalSection[]
}
```

El contenido es **datos tipados, no HTML ni Markdown**, así que se renderiza con JSX seguro (sin `dangerouslySetInnerHTML`) y se puede testear sin parsers.

### 4.2. Datos de la organización (`organization.ts`)

```ts
export const organization = {
  legalName: '…',        // razón social o nombre de la iglesia
  rut: '…',
  address: '…',
  privacyEmail: '…',
  retentionDays: 90,     // 3 meses desde el paseo (decisión de la iglesia); el test PV-03 falla si es <= 0
}
```

Los valores reales ya están cargados. Si alguno vuelve a ser un placeholder, la build **no debe publicarse**. El test `PV-03` lo hace cumplir (§7).

### 4.3. Visor en diálogo (`LegalDialog`)

Es un **atajo**: se usa solo desde el formulario para leer el documento sin perder los datos. La fuente de verdad pública es la página de §4.5.

* Usa el elemento nativo `<dialog>` con `showModal()`, que da gestión de foco y cierre con `Escape` sin librerías.
* Contiene un índice de secciones con enlaces a sus anclas, el título, la versión y la fecha, y un botón `Cerrar`.
* Al abrir, el foco va al título del documento. Al cerrar, **vuelve al elemento que lo abrió**.
* Ambos documentos usan el mismo componente, con la prop `document: LegalDocument`.
* Estilos solo con Tailwind. El fondo no se desplaza mientras el diálogo está abierto. Mobile-first y legible a 320 px de ancho.

### 4.4. Puntos de acceso

1. **`SiteFooter`** al final de `App.tsx`: enlaces `Política de Privacidad` y `Términos y Condiciones`, visibles en **todos** los pasos y también en la pantalla de éxito.
2. **`ConsentFields`** en `PaymentStep`: los mismos enlaces dentro del texto de cada checkbox.

* Los enlaces del **pie** son `<a href="/privacidad">` y `<a href="/terminos">`, con URL real, así Google los detecta. En el formulario se abren en **otra pestaña** (`target="_blank"`, `rel="noopener noreferrer"`) para no perder lo escrito. En las páginas de los documentos navegan en la misma pestaña, sin recargar.
* Los enlaces dentro de `ConsentFields` abren `LegalDialog` (`<button type="button">`) para no sacar al usuario del formulario. Además muestran un enlace secundario "Abrir en una página nueva" con `target="_blank"` y `rel="noopener"`.
* Abrir cualquiera de ellos **nunca** reinicia ni pierde los datos del formulario.

### 4.5. Rutas públicas (`src/ui/router.ts`)

La SPA no tiene router y solo necesita tres rutas, así que no se agrega `react-router`:

| Ruta | Vista |
| --- | --- |
| `/` | `RegistrationWizard` con el banner (comportamiento actual) |
| `/privacidad` | `LegalPage` con `privacyPolicy` |
| `/terminos` | `LegalPage` con `termsAndConditions` (SPEC-004) |
| cualquier otra | Vuelve a `/` con `history.replaceState` |

* Usa la History API (`pushState` y el evento `popstate`) y expone un hook `usePathname()`. `App.tsx` elige la vista según la ruta.
* `LegalPage` renderiza `LegalDocumentView` completo, con `<title>` propio (`document.title`), un enlace `Volver al registro` (a `/`) y el pie.
* **Hosting (Vercel):** el servidor debe devolver `index.html` para `/privacidad` y `/terminos` (*SPA fallback*); si no, la URL responde `404` y Google rechaza la verificación. El dev server de Vite ya lo hace. En Vercel se configura con un `vercel.json` en la raíz que reescribe todo lo que no sea un archivo estático a `index.html`:

```json
{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
```

  Vercel sirve primero los archivos reales (`/assets/*`, `/logo.png`), así que la reescritura solo afecta a las rutas de la SPA. El dominio de las URLs registradas en Google debe ser el de producción (propio o `*.vercel.app`), no el de una *preview*, porque esas URLs cambian en cada despliegue.
* Se publica una URL por documento, que son las que se pegan en la consola de Google.
* El contenido de la página es **HTML renderizado por React en el cliente**. Si la verificación de Google no lo lee bien, el plan B es prerenderizar esas dos rutas en el build (§10).

## 5. Consentimiento (dominio)

`src/domain/consent.ts`, TypeScript puro, sin imports de React ni del DOM.

```ts
export interface ConsentState {
  acceptedTerms: boolean
  acceptedPrivacy: boolean
  /** Autorización de fotografías y videos (SPEC-004 §2.9). Casilla propia, obligatoria por decisión de la iglesia. */
  acceptedImages: boolean
}

export interface ConsentRecord {
  privacyVersion: string
  termsVersion: string
  acceptedAt: string   // ISO 8601 UTC
  imagesAuthorized: boolean // casilla de fotos y videos (SPEC-004 §2.9)
}

export type ConsentErrors = Partial<Record<keyof ConsentState, string>>

validateConsent(state: ConsentState): ConsentErrors
buildConsentRecord(versions: { privacy: string; terms: string }, now: Date, state: ConsentState): ConsentRecord
```

* `validateConsent` devuelve error para cada casilla sin marcar:
  * `acceptedPrivacy`: "Debes aceptar la Política de Privacidad para continuar"
  * `acceptedTerms`: "Debes aceptar los Términos y Condiciones para continuar"
* `buildConsentRecord` recibe `now` por parámetro, así que es determinista y testeable sin mocks de reloj. `imagesAuthorized` se toma de `state.acceptedImages`. Hoy el envío exige las tres casillas, así que siempre viaja `true`; el campo deja la autorización explícita y permite que sea opcional en el futuro.
* El estado de las casillas vive en `RegistrationWizard`, junto con `paymentData`.

### 5.1. Cambio en el contrato con Make

`MakePayload` (SPEC-001 §5) gana un campo `consent: ConsentRecord`:

```json
{
  "depositMadeBy": "María Pérez",
  "voucher": "data:image/jpeg;base64,/9j/4AAQ...",
  "consent": {
    "privacyVersion": "2026-12-01",
    "termsVersion": "2026-12-01",
    "acceptedAt": "2026-11-27T15:04:05.000Z",
    "imagesAuthorized": true
  },
  "participants": [ "…" ]
}
```

* Make debe guardar esas tres columnas en Google Sheets. Es la **evidencia** de que el principal aceptó qué versión y cuándo.
* No se guarda ni se envía la IP ni el user agent: es dato personal adicional que no hace falta.
* `buildMakePayload` pasa a recibir `consent: ConsentRecord` y lo copia tal cual al payload.
* **Compatibilidad:** el escenario de Make debe tolerar la ausencia de `consent` hasta que se despliegue la SPA nueva.

## 6. Interacción en el paso de pago

`ConsentFields` se ubica **encima** del botón `Finalizar inscripción` y debajo del voucher.

1. **Tres casillas separadas, sin marcar de inicio** (el consentimiento no se agrupa ni se preselecciona):
   * `Leí y acepto la Política de Privacidad.`
   * `Leí y acepto los Términos y Condiciones.`
   * `Autorizo que se tomen y publiquen fotografías y videos del paseo en los que aparezcan yo y las personas que inscribo.` Es una casilla propia, **obligatoria por decisión de la iglesia** (ver la nota legal de SPEC-004 §6).
2. **Declaración dentro del texto de la casilla de privacidad:** "Declaro que cuento con la autorización de las personas que estoy inscribiendo, y que soy madre, padre, tutor o cuidador legal de los menores de edad del registro."
3. Privacidad y términos tienen su enlace al documento (abre `LegalDialog`) y un enlace secundario "Abrir en una página nueva" (`/privacidad`, `/terminos`). La casilla de fotos remite a la sección 9 de los Términos.
4. **El botón no se deshabilita.** Siguiendo el patrón de errores ya existente (revelar al intentar enviar), si falta alguna casilla al pulsar `Finalizar inscripción`:
   * se muestran los errores de `validateConsent` bajo cada casilla,
   * **no se hace el POST**,
   * el foco va a la primera casilla con error.
5. Cada casilla expone su error con `aria-describedby` y `aria-invalid`.
6. Cambiar de paso o volver atrás **no desmarca** las casillas.
7. El orden de validación al enviar es: voucher y depositante (SPEC-002 §3), luego consentimiento.
8. **Sin auto-focus** al entrar al paso de pago: se mantiene la regla de SPEC-002 §3.2.

## 7. Matriz de Casos de Prueba (TDD)

IDs con prefijo `PV-` (privacidad). Los tests empiezan con el ID, p. ej. `it('PV-05: …')`.

### 7.1. Dominio y contenido

| ID | Unidad | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `PV-01` | `validateConsent` | Las tres casillas en `false` | Devuelve error en `acceptedPrivacy`, `acceptedTerms` y `acceptedImages` ("Debes autorizar el uso de fotografías y videos para continuar") |
| `PV-02` | `validateConsent` | Las tres en `true` | Devuelve `{}` |
| `PV-03` | `organization` | Cualquier campo vacío, con corchetes o `POR DEFINIR`, o con `retentionDays <= 0` | El test falla (bloquea publicar con placeholders) |
| `PV-04` | `buildConsentRecord` | Versiones `"v1"` / `"v2"` y `now = 2026-11-27T15:04:05Z` | Con las tres casillas marcadas devuelve `{ privacyVersion: "v1", termsVersion: "v2", acceptedAt: "2026-11-27T15:04:05.000Z", imagesAuthorized: true }`; con `acceptedImages: false`, `imagesAuthorized` es `false` |
| `PV-05` | `buildMakePayload` | Con un `ConsentRecord` | El payload incluye `consent` idéntico y mantiene el resto del contrato |
| `PV-06` | `privacyPolicy` | Estructura del documento | Tiene `id: 'privacy'`, versión no vacía, las 9 secciones de §3 en orden, y `id` de sección únicos |
| `PV-07` | `privacyPolicy` | Contenido obligatorio | Menciona las 5 finalidades (incluidas fotografías y videos), los derechos de §3.7, el correo `organization.privacyEmail` y a cada tercero de §3.5 |
| `PV-27` | `privacyPolicy` | Contacto heredado (§3.2) | La sección `datos` dice que un adicional sin correo o teléfono se registra con los del participante principal |
| `PV-28` | `privacyPolicy` | Página del QR (SPEC-007 §6.4) | La sección `finalidades` menciona la página del código QR, el RUT parcial, el teléfono del participante principal y que no se comparta el enlace |
| `PV-29` | `privacyPolicy` | Supabase como destinatario | La sección `destinatarios` nombra a Supabase |

### 7.2. Componentes

| ID | Componente | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `PV-08` | `SiteFooter` | Renderizado | Muestra los enlaces a la Política y a los Términos |
| `PV-09` | `SiteFooter` / `LegalDialog` | Clic en `Política de Privacidad` | Se abre un diálogo con el título y la versión del documento |
| `PV-10` | `LegalDialog` | Abrir y pulsar `Escape` o `Cerrar` | Se cierra y el foco vuelve al botón que lo abrió |
| `PV-11` | `LegalDialog` | Abrir | El foco queda dentro del diálogo, en el título |
| `PV-12` | `LegalDocumentView` | Clic en un ítem del índice | Se desplaza a la sección con ese `id` (con `scrollIntoView?.`) |
| `PV-13` | `LegalDialog` | Abrir con datos ya ingresados en el formulario | Al cerrar, los datos del wizard se conservan intactos |
| `PV-14` | `ConsentFields` | Render inicial | Tres casillas **sin marcar**; privacidad y términos con su enlace |
| `PV-15` | `PaymentStep` | `Finalizar inscripción` con voucher y depositante válidos pero sin casillas | Muestra ambos errores, **no** llama a `fetch`, y el foco va a la primera casilla (privacidad) |
| `PV-16` | `PaymentStep` | Solo marca privacidad y envía | Error solo en términos; no hay `POST` |
| `PV-17` | `PaymentStep` | Marca las tres y envía | Hace `POST` con `consent` correcto y muestra la pantalla de éxito |
| `PV-18` | `PaymentStep` | Marca las tres, vuelve al paso anterior y regresa | Las casillas siguen marcadas |
| `PV-19` | `PaymentStep` | Llegar al último paso | Ningún input tiene el foco (se mantiene `U-06`) |
| `PV-20` | `SuccessScreen` | Envío exitoso | El pie con los enlaces sigue visible |
| `PV-21` | `router` / `App` | Ruta `/privacidad` | Muestra la política completa **sin** diálogo ni formulario, con `document.title` propio |
| `PV-22` | `router` / `App` | Ruta `/terminos` | Muestra los términos completos con su `document.title` |
| `PV-23` | `router` / `App` | Ruta desconocida | Vuelve a `/` y muestra el formulario |
| `PV-24` | `SiteFooter` | Los enlaces del pie | Son `<a>` con `href="/privacidad"` y `href="/terminos"` |
| `PV-25` | `LegalPage` | `Volver al registro` | Navega a `/` sin recargar la página |
| `PV-26` | `ConsentFields` | Enlace "Abrir en una página nueva" | Tiene `target="_blank"` y `rel` con `noopener` |

## 8. Criterios de Aceptación (Definition of Done)

1. Los tests de SPEC-001, SPEC-002 y `PV-01` a `PV-29` pasan en verde.
2. Estilos **solo con Tailwind**, mobile-first, y con el contraste AA que ya exigen los tokens de `src/index.css`.
3. Ningún texto legal queda con valores placeholder (`PV-03`) y la iglesia aprobó el contenido de §3.
4. El contrato nuevo con Make está documentado en SPEC-002 §4.1 y el escenario de Make guarda las columnas de `consent`.
5. El diálogo se puede usar solo con teclado, con foco gestionado y `Escape` para cerrar.
6. `vercel.json` con la reescritura a `index.html` está versionado, y `https://<dominio>/privacidad` y `/terminos` responden `200` en producción, por HTTPS y sin login, y están registradas en la consola de Google.

## 9. Cambios a otros specs al aprobar este

| Spec | Cambio |
| --- | --- |
| SPEC-001 §5 | `MakePayload` gana `consent`; `buildMakePayload` recibe `ConsentRecord`; se añade el caso `PV-05` |
| SPEC-002 §2.5 | `PaymentStep` incluye `ConsentFields` antes de `Finalizar inscripción` |
| SPEC-002 §4.1 | El JSON de ejemplo incluye `consent` |
| SPEC-002 §5 | Se referencian los casos `PV-*` en la matriz de pruebas |
| Especificación técnica §5 | El flujo de Make guarda la evidencia del consentimiento |
| `CLAUDE.md` | Documentar la capa `src/content/` y la regla de que no importa de `components` |

## 10. Decisiones abiertas

1. **Resuelta:** páginas con URL propia (para Google) más diálogo como atajo, alojadas en Vercel con `vercel.json` (§4.5). Pendiente: comprobar que la verificación de Google lee bien una página renderizada en el cliente. Si no, hay que prerenderizar `/privacidad` y `/terminos` en el build.
1. **Resuelta:** la app no accede a datos de Google de los usuarios. Si eso cambia (login con Google, Sheets o Drive con OAuth propio), la política debe sumar una sección con los *scopes* y el uso limitado de esos datos antes de publicar.
2. **Resuelta:** plazo de 90 días y datos del responsable cargados en `organization.ts`.
3. **Lista de terceros** (§3.5): confirmar con el escenario real de Make qué proveedor de IA y de correo se usan, y si el voucher se guarda además de analizarse.
4. **Sin IP ni user agent** en la evidencia (§5.1): se prefiere minimizar. Si asesoría legal pide más evidencia, se reevalúa.
