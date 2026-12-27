# SPEC-002: Arquitectura UI, Flujo Multi-Step e Integración con Make

* **Estado:** Borrador para revisión (SDD), v4 (datos de transferencia, envío robusto, pantalla de espera y "Deshacer", SPEC-005)
* **Capa:** Presentación (React + TypeScript + Tailwind CSS) e infraestructura (cliente HTTP)
* **Dependencias:** `SPEC-001` (tipos, validaciones, tarifas y `buildMakePayload`), `SPEC-003` (consentimiento, rutas `/privacidad` y `/terminos`, `LegalDialog`) y `SPEC-004` (términos y condiciones)
* **Metodología:** TDD (Vitest + React Testing Library)

## 1. Objetivo y Alcance

Definir la arquitectura de componentes, el manejo de estado del formulario *multi-step*, las reglas de interacción UX y el contrato de integración con el webhook de Make.

---

## 2. Arquitectura de Componentes

### 2.1. Sección informativa (`EventInfoBanner`)

Se ubica en la parte superior del formulario o en una sección dedicada. Debe mostrar:

* **Tabla de tarifas:** 0 a 5 años $0 (no pagan) · 6 a 10 años $4.500 · 11 años en adelante $9.000.
* **Condiciones de transporte (buses de acercamiento):**
  1. El bus de acercamiento tiene un límite de 65 personas (SPEC-006).
  2. Salida única desde la iglesia, sin paradas intermedias hasta el recinto.
  3. El regreso no tiene paradas intermedias; la única parada es la iglesia.
  4. El horario de salida se comunica en los servicios de la iglesia y/o el mismo día o el día anterior.
  5. Si no quedan asientos en el bus, los menores de 6 años viajan en el asiento de su apoderado.
* Estas cuatro reglas viven en una única fuente, `src/content/transportRules.ts`, que consumen `EventInfoBanner` y los Términos y Condiciones (SPEC-004 §3). No se duplican en el componente.

### 2.2. Contenedor multi-step (`RegistrationWizard`)

Estado:

* `participants: Participant[]`: se inicializa con 1 elemento con `isPrincipal: true`.
* `currentStepIndex: number`: `0..participants.length - 1` son los steps de participantes y `participants.length` es el step de pago.
* `paymentData: PaymentData`: contiene `depositMadeBy` y `voucher`.
* `consent: ConsentState` (`{ acceptedTerms, acceptedPrivacy, acceptedImages }`, SPEC-003 §5): las tres casillas inician en `false` y se conservan al cambiar de step.
* `submissionStatus: 'idle' | 'submitting' | 'success' | 'error'`, y `errorReason` (`'connection' | 'rejected' | 'unavailable' | 'config'`) para elegir el mensaje de error (SPEC-005 §3.6).
* `lastRemoved`: la última eliminación, para "Deshacer" (SPEC-005 §8).
* Refs: `inFlight` (bloqueo síncrono contra el doble envío) y `submissionId` (se reutiliza en los reintentos y se descarta si cambian los datos, SPEC-005 §3.2, §3.5).

### 2.3. Step de participante (`ParticipantStep`)

Formulario reutilizable para el participante principal y hasta 4 adicionales (máximo 5 en total).

| Campo | Control | Notas |
| --- | --- | --- |
| Nombre | `input text` | `maxLength={250}`; recibe el auto-focus |
| Apellido | `input text` | `maxLength={250}` |
| RUT | `input text` | placeholder `12345678-5`; se formatea al salir del campo (§3.6); valida dígito verificador y duplicados (SPEC-001 §3.1, §3.7). El wizard pasa como `otherRuts` solo los RUT de los participantes **anteriores**, así que el error aparece en quien repitió el RUT y no en el original |
| Sexo | `select` o radio | opciones: Femenino / Masculino |
| Edad | `input number` | `min=0`, `step=1`; ayuda visible: "Si es menor de 1 año, ingresa 0". El principal debe tener 18 años o más (SPEC-001 §3.7) |
| Correo electrónico | `EmailAutocompleteInput` | obligatorio en el principal, opcional en los adicionales |
| Número telefónico | `input tel` | placeholder `+56 9 XXXX XXXX`; obligatorio en el principal, opcional en los adicionales |
| Requerimiento de transporte | radio **Sí / No** | obligatorio; sin valor preseleccionado; con el bus lleno, "Sí" se deshabilita para mayores de 5 años (SPEC-006) |

* **Indicadores visuales:** en el step del principal, el correo y el teléfono se marcan como **obligatorios**. En los adicionales se marcan como **opcionales**, y el subtítulo del step avisa: "Correo y teléfono son opcionales para esta persona. Si los dejas vacíos, usaremos los del contacto principal." (SPEC-001 §5).
* **Acciones del step:**
  * `Agregar otro participante` (solo en el último participante): se muestra mientras `participants.length < 5` y está habilitado solo si `validateParticipant` devuelve `{}`. Con 5 participantes se reemplaza por el texto "Máximo 5 personas por inscripción. Si son más, haz otra inscripción." (SPEC-005 §9).
  * `Continuar al pago` (solo en el último participante): valida a todos los participantes. Si alguno es inválido, navega a él y muestra sus errores; si no, navega al step de pago.
  * `Siguiente participante` (en los participantes intermedios, después de haber vuelto atrás): valida el step actual y avanza al siguiente.
  * `Anterior`: vuelve al step anterior sin validar y sin perder los datos.
  * `Eliminar participante`: solo existe para participantes adicionales. Ver la regla de navegación en §3.4.

### 2.4. Componente `EmailAutocompleteInput`

* Consume `getEmailSuggestions` de SPEC-001, que no distingue mayúsculas.
* Al escribir `@`, despliega un listado flotante con los dominios.
* Permite seleccionar con clic o con teclado (`ArrowDown`, `ArrowUp`, `Enter`, `Escape`). Al seleccionar, completa el input y cierra el listado.

### 2.5. Último step: resumen y pago (`PaymentStep`)

* **Resumen:** muestra el desglose por participante y el **monto total** calculado por `calculateRegistrationSummary`.
* **Datos para la transferencia (`BankTransferDetails`, SPEC-005 §2.3):** titular, RUT, banco, tipo y número de cuenta, correo y monto, desde `bankAccount` (`organization.ts`), con botón "Copiar" por dato y "Copiar todos los datos".
* **Campos obligatorios:**
  * `Nombre de quien hizo la transferencia` (`input text`, campo `depositMadeBy`).
  * `Voucher / comprobante de pago` (`input file` con `accept=".png,.jpg,.jpeg,image/png,image/jpeg"`), validado con `validateVoucher`. Antes de codificarlo, `compressVoucher` reduce los archivos de más de 1 MB (SPEC-005 §4).
* **Consentimiento (`ConsentFields`, SPEC-003 §6):** tres casillas separadas y sin marcar (Política de Privacidad, Términos y Condiciones, y autorización de fotografías y videos), ubicadas entre el voucher y el botón final. Cada una enlaza a su documento.
* **Acción final:** botón `Finalizar inscripción`, deshabilitado mientras `submissionStatus === 'submitting'`. No se deshabilita por falta de consentimiento: al pulsarlo sin las tres casillas se muestran los errores de `validateConsent` y **no se envía** el `POST`.
* **Orden de validación al finalizar:** voucher y depositante, luego consentimiento. Si el consentimiento es válido, se construye `buildConsentRecord(versions, new Date())` y se pasa a `buildMakePayload`.

### 2.6. Rutas, pie legal y páginas de documentos

`App.tsx` elige la vista según el `pathname` con el ruteo mínimo de SPEC-003 §4.5 (`src/ui/router.ts`, sin `react-router`):

| Ruta | Vista |
| --- | --- |
| `/` | Banner + `RegistrationWizard` (comportamiento actual) |
| `/privacidad` | `LegalPage` con la Política de Privacidad |
| `/terminos` | `LegalPage` con los Términos y Condiciones |
| `/inscripcion/{id}` | `RegistrationLookupPage`: consulta de solo lectura de la inscripción que abre el QR (SPEC-007); con sesión de admin suma el check-in (SPEC-008 §6.5) |
| `/admin` | `AdminPage`: login y menú de administración (SPEC-008). Sin enlace desde el sitio público |
| otra | redirige a `/` con `history.replaceState` |

* `SiteFooter` se muestra en **todas** las vistas, incluida `SuccessScreen`, con enlaces `<a href>` a `/privacidad` y `/terminos`.
* Navegar al pie o abrir `LegalDialog` desde el formulario **no pierde** los datos del wizard.
* El hosting (Vercel) reescribe todas las rutas a `index.html` mediante `vercel.json` (SPEC-003 §4.5).

---

## 3. Reglas de Interacción UX

1. **Auto-focus en steps de participantes:** al montar el formulario o al llegar a un step de participante (avanzando, agregando, retrocediendo o después de eliminar), el foco se posiciona en el input `Nombre` (`ref.current?.focus()`).
2. **Excepción en el step de pago:** al entrar a `PaymentStep` **no se aplica auto-focus** en ningún campo.
3. **Feedback de validación:** los mensajes de `validateParticipant` / `validateVoucher` se muestran debajo de cada campo antes de permitir avanzar.
4. **Eliminar un participante:** se quita del arreglo y el wizard navega al **participante anterior** (`currentStepIndex = índiceEliminado - 1`). Los participantes posteriores conservan sus datos y su orden. Se muestra "Eliminaste a {nombre}." con un botón **Deshacer**, sin temporizador, que desaparece con la siguiente navegación; deshacer reinserta al participante en su posición y navega a él (SPEC-005 §8).
5. **Autocompletado del teléfono:** al salir del campo (`blur`), si el valor es un teléfono válido después de `normalizePhone`, el input se reescribe con `formatPhone`. Por ejemplo, `"912345678"` → `"+56 9 1234 5678"`.
6. **Formato del RUT:** al salir del campo (`blur`), el input se reescribe con `formatRut` en el formato `26905429-8`. Si el usuario no escribió el guion, se agrega antes del dígito verificador (`"269054298"` → `"26905429-8"`), y los puntos se quitan.
7. **Sugerencia de correo:** al salir del campo de correo, si `getEmailTypoSuggestion` encuentra un typo, se muestra "¿Quisiste decir …?" como botón que reemplaza el valor. No es un error (SPEC-005 §6.2).

---

## 4. Integración con el Webhook de Make

### 4.1. Contrato de envío (`POST`)

* **URL:** `import.meta.env.VITE_MAKE_WEBHOOK_URL`, definida en `.env.local`. Ese archivo no se versiona porque `*.local` está en `.gitignore`. Se versiona un `.env.example` con valores de ejemplo.
* **API key:** `import.meta.env.VITE_MAKE_API_KEY`, también en `.env.local`, enviada en el header `x-make-apikey`. Si falta la URL o la key, `submitRegistration` lanza un error y **no hace la petición**.
* **Headers:** `Content-Type: application/json`, `x-make-apikey: <VITE_MAKE_API_KEY>` e `Idempotency-Key: <submissionId>`.
* **CORS:** el header personalizado hace que el navegador envíe antes una petición `OPTIONS` (*preflight*). Make debe responderla permitiendo los headers `x-make-apikey` e `Idempotency-Key` y el origen de la app; si no, el navegador bloquea el envío.
* **Body:** el resultado de `buildMakePayload` (SPEC-001 §5):

```json
{
  "submissionId": "7f1c2a4e-0b7d-4c2e-9f4a-1d2b3c4d5e6f",
  "depositMadeBy": "María Pérez",
  "voucher": "data:image/jpeg;base64,/9j/4AAQ...",
  "voucherMimeType": "image/jpeg",
  "consent": {
    "privacyVersion": "2026-12-01",
    "termsVersion": "2026-12-01",
    "acceptedAt": "2026-12-05T15:04:05.000Z",
    "imagesAuthorized": true
  },
  "participants": [
    {
      "nameAndLastName": "María Pérez",
      "rut": "12345678-5",
      "age": 35,
      "sex": "femenino",
      "phone": "+56912345678",
      "email": "maria@gmail.com",
      "needsTransport": true,
      "is_contact_principal": true
    },
    {
      "nameAndLastName": "Tomás Pérez",
      "rut": "10000013-K",
      "age": 8,
      "sex": "masculino",
      "phone": "+56912345678",
      "email": "maria@gmail.com",
      "needsTransport": true,
      "is_contact_principal": false
    }
  ]
}
```

* **Contacto de los adicionales:** si un adicional no ingresó teléfono o correo, el payload lleva los del principal en ese campo (SPEC-001 §5). En el ejemplo, Tomás no ingresó ninguno.
* **Consentimiento:** `consent` lo arma `buildConsentRecord` (SPEC-003 §5) con las versiones vigentes de los documentos y la hora del envío. No se envían IP ni *user agent*. El escenario de Make guarda esas tres columnas como evidencia y debe tolerar su ausencia mientras se despliega la SPA nueva.
* **Mimetype del voucher:** `voucherMimeType` viaja como campo aparte (`image/png` o `image/jpeg`), derivado de la data URL. Así Make no tiene que parsear el prefijo para decidir el formato.
* **Conversión del voucher:** la función de infraestructura `fileToDataUrl(file: File): Promise<string>` usa `FileReader.readAsDataURL` y entrega el string a `buildMakePayload`.
* **Cliente:** `submitRegistration(payload: MakePayload, options?): Promise<void>` lanza `SubmitError` (`kind: 'timeout' | 'network' | 'http' | 'config'`) si falta configuración, si pasan 120 s sin respuesta (SPEC-005 §3.4), si falla la red o si la respuesta no es `2xx`. Con `autoRetry` reintenta una vez los errores transitorios; está apagado mientras `MAKE_DEDUPLICATES` sea `false` (SPEC-005 §3.3, §3.4).

### 4.2. Manejo de la respuesta

* **Éxito (`2xx`):** se muestra una pantalla de confirmación que indica que el registro fue **recibido** y que, cuando se valide el pago, la entrada digital con código QR llegará al correo del participante principal. Al final dice "Para más información o dudas, escribe a" con un enlace `mailto:` a `organization.privacyEmail` (tesoreriacymlaflorida@gmail.com). La SPA no hace seguimiento del estado del pago.
* **Mientras se espera:** `SubmittingOverlay`, un `<dialog>` modal con fondo `ink/70` que bloquea toda la pantalla y no se puede cerrar; el navegador pide confirmación si se intenta salir de la página (SPEC-005 §3.7).
* **Error (`4xx` / `5xx` / red / timeout):** se muestra una alerta con el mensaje según el motivo (SPEC-005 §3.6), con el foco en ella y sin borrar los datos del formulario, para que el usuario pueda reintentar.

### 4.3. Consideración de seguridad

Toda variable `VITE_*` se incluye en el bundle público, así que cualquier persona puede ver la URL del webhook **y la API key**. La key sirve como filtro básico contra tráfico accidental, pero no es un secreto. El escenario de Make debe validar el header `x-make-apikey` y la estructura del payload antes de procesarlo, y conviene poder rotar la key (cambiarla en Make y en las variables de entorno de Vercel, y volver a desplegar).

---

## 5. Matriz de Casos de Prueba UI e Integración (TDD)

| ID | Componente / flujo | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `U-01` | `EventInfoBanner` | Renderizado inicial | Muestra las tarifas ($0, $4.500, $9.000) y las 5 reglas de transporte |
| `U-02` | `ParticipantStep` | Carga inicial del step 1 | El input `Nombre` tiene el foco (`document.activeElement`) |
| `U-03` | `RegistrationWizard` | Agregar un participante | Al pasar al step 2, el input `Nombre` recibe el foco |
| `U-04` | `RegistrationWizard` | Límite del grupo | Con 5 participantes, `Agregar otro participante` no está disponible |
| `U-05` | `EmailAutocompleteInput` | El usuario escribe `"juan@"` y hace clic en una opción | Se despliega la lista; al hacer clic, se completa el input y se cierra la lista |
| `U-06` | `PaymentStep` | Llegar al último step | Muestra el monto total correcto y **ningún input** tiene el foco |
| `U-07` | `PaymentStep` | Envío exitoso a Make | `POST` JSON con `depositMadeBy`, `voucher` (data URL), `voucherMimeType`, `consent` y `participants` (sin `amount`), con el header `x-make-apikey`; muestra la pantalla de éxito |
| `U-08` | `PaymentStep` | Fallo de red en Make | Muestra un error y conserva los datos para reintentar |
| `U-09` | `RegistrationWizard` | Eliminar al participante 3 de 4 estando en su step | Quedan 3 participantes, el wizard muestra el participante 2 con el foco en `Nombre`, y el antiguo participante 4 conserva sus datos |
| `U-10` | `ParticipantStep` | Teléfono `"912345678"` y luego `blur` | El input muestra `"+56 9 1234 5678"` |
| `U-11` | `ParticipantStep` | RUT repetido en el participante 2 | Se muestra "Este RUT ya fue ingresado en este registro" y no se puede avanzar |
| `U-12` | `PaymentStep` | Adjuntar un archivo `.pdf` | Se muestra un error de tipo y no se puede finalizar |
| `U-13` | `PaymentStep` | Adjuntar una imagen de más de 5 MB | Se muestra un error de tamaño y no se puede finalizar |
| `U-14` | `ParticipantStep` | RUT `"269054298"` y luego `blur` | El input muestra `"26905429-8"` |
| `U-15` | `PaymentStep` | Finalizar con voucher y depositante válidos, sin aceptar nada | Muestra ambos errores de consentimiento y **no** hace `POST` (detalle en `PV-15` a `PV-17`) |
| `U-16` | `PaymentStep` | Envío exitoso con las tres casillas marcadas | El `POST` incluye `consent` con las versiones vigentes y `acceptedAt` en ISO 8601 |
| `U-17` | `App` | Abrir `/privacidad` y `/terminos` | Cada ruta muestra su documento completo, sin formulario (detalle en `PV-21` a `PV-23`) |
| `U-42` | `ParticipantStep` | Step de un adicional | El subtítulo dice "Si los dejas vacíos, usaremos los del contacto principal."; el step del principal no lo muestra |
| `U-43` | `fetchSeatsTaken` | RPC responde `65` | Llama a `rpc('transport_seats_taken')` y devuelve `65` (SPEC-006) |
| `U-44` | `fetchSeatsTaken` | Sin variables / error / valor no entero | Devuelve `null` sin lanzar (SPEC-006) |
| `U-45` | `RegistrationWizard` | Bus lleno; adulto | "Sí" deshabilitado y se ve "ya completó sus 65 asientos" (SPEC-006) |
| `U-46` | `RegistrationWizard` | Bus lleno; menor de 6 | "Sí" habilitado y se ve "viaja en el asiento de su apoderado" (SPEC-006) |
| `U-47` | `RegistrationWizard` | 64 asientos tomados o conteo `null` | "Sí" habilitado para un adulto (SPEC-006) |
| `U-48` | `SuccessScreen` | Envío exitoso | Dice "Para más información o dudas, escribe a" con un enlace `mailto:` a `organization.privacyEmail` |
| `U-18` a `U-41` | varios | Datos de transferencia, envío robusto, pantalla de espera, "Deshacer", máximo, typo de correo y objetivos táctiles | Definidos en SPEC-005 §13.2 y §13.3 |

> Los casos de consentimiento, visor y rutas tienen su matriz completa en SPEC-003 (`PV-01` a `PV-27`) y SPEC-004 (`TC-01` a `TC-13`). Los `U-15` a `U-17` son los puntos de entrada de integración desde esta capa.

---

## 6. Criterios de Aceptación (Definition of Done)

1. Todos los tests de SPEC-001, SPEC-002 (`U-01` a `U-48`; `U-49` y `U-50` están en SPEC-005 §13), SPEC-003, SPEC-004, SPEC-005 y SPEC-006 pasan en verde.
2. Los estilos se implementan **solo con Tailwind CSS** (sin CSS-in-JS ni Styled Components), con diseño responsivo *mobile-first*.
3. No hay valores hardcodeados: la URL y la API key se inyectan con `import.meta.env.VITE_MAKE_WEBHOOK_URL` y `import.meta.env.VITE_MAKE_API_KEY`.
