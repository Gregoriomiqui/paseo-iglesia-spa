# SPEC-005: Mejoras de Robustez y UX del Registro

* **Estado:** Implementado (SDD), v2. Pendientes externos: D-2 y D-3 (§12) y la verificación manual (§14)
* **Capa:** Dominio (`src/domain/`), contenido (`src/content/legal/`), infraestructura (`src/infra/`) y presentación (React + Tailwind)
* **Dependencias:** `SPEC-001` (RUT, correo, tarifas, payload), `SPEC-002` (wizard, `PaymentStep`, envío a Make), `SPEC-004` (Términos §2.4 y versionado)
* **Metodología:** TDD (Vitest + React Testing Library)
* **Origen:** informe de revisión de la SPA (diciembre 2026)

## 1. Objetivo y Alcance

Corregir los problemas detectados en la revisión, ordenados por prioridad:

| # | Punto | Prioridad | Sección |
| --- | --- | --- | --- |
| 1 | Datos para pagar: banco, cuenta, RUT y titular, con botón "Copiar" | **Crítica** | §2 |
| 2 | Envío: timeout, reintento, bloqueo de envíos duplicados y pantalla de espera | Importante | §3 |
| 3 | Tamaño del voucher en base64 dentro del JSON | Importante | §4 |
| 4 | RUT con ceros o demasiado bajo pasa como válido | Media | §5 |
| 5 | Correo demasiado permisivo (`a@b.c`, `a@gmial.com`) | Media | §6 |
| 6 | `getFare` acepta edades negativas o decimales | Media | §7 |
| 7 | Eliminar participante sin confirmación ni deshacer | Menor | §8 |
| 8 | El botón de agregar desaparece sin explicar el máximo | Menor | §9 |
| 9 | Correo mal cortado en la pantalla final | Menor | §10 |
| 10 | Radios y casillas de 20 px (objetivo táctil mínimo 24 px) | Menor | §11 |

**Fuera de alcance:** pasarela de pago, seguimiento del estado del pago y cambios al escenario de Make más allá de los que exige el contrato (§3.3).

Los casos de prueba **continúan las series existentes** (`T-`, `V-`, `A-`, `P-` de SPEC-001 y `U-` de SPEC-002), para que cada test viva junto a los demás de su módulo. §13 indica qué filas se agregan a cada matriz.

---

## 2. Datos para pagar (crítico)

### 2.1. Problema

En la pantalla de pago y en los Términos solo se dice que "el pago se hace por depósito o transferencia, fuera de esta aplicación". No hay banco, número de cuenta, RUT ni titular. El usuario no sabe a dónde transferir.

### 2.2. Fuente única de datos

Se exporta `bankAccount` desde `src/content/legal/organization.ts` (como constante aparte, no dentro de `organization`, para no romper `PV-03`), que ya es la fuente de los datos de la organización:

```ts
export interface BankAccount {
  bankName: string      // "Banco Estado"
  accountType: string   // "Cuenta Corriente" | "Cuenta Vista" | "Cuenta RUT" | ...
  accountNumber: string // display format, as the bank prints it: "0240-2264-503"
  holderName: string    // account holder
  holderRut: string     // "65167955-9", validated with validateRut
  email: string         // where the bank sends the transfer notice (tesorería)
}
```

* **Valores vigentes** (entregados por la tesorería, §12 D-1):

| Campo | Valor |
| --- | --- |
| `bankName` | `Banco de Chile` |
| `accountType` | `Cuenta Corriente` |
| `accountNumber` | `0240-2264-503` |
| `holderName` | `Iglesia Alianza Cristiana y Misionera de La Florida` (= `organization.legalName`, confirmado por la tesorería, D-5) |
| `holderRut` | `65167955-9` |
| `email` | `tesoreriacymlaflorida@gmail.com` |

* `holderName`, `holderRut` y `email` son los mismos datos de la organización: se toman de `organization.legalName`, `organization.rut` y `organization.privacyEmail`, no se repiten. `V-30` verifica que coincidan.
* No se publica con datos de ejemplo: `V-30` falla si algún campo está vacío o contiene `TODO`/`XXXX`, igual que `TC-03` con la política de devoluciones.
* `holderRut` debe pasar `validateRut`.

### 2.3. Componente `BankTransferDetails`

Se muestra en `PaymentStep`, **entre el resumen del total y el campo "Nombre de quien hizo la transferencia"**, con el título "Datos para la transferencia".

| Dato | Se muestra | Botón "Copiar" | Texto copiado |
| --- | --- | --- | --- |
| Banco | sí | no | — |
| Tipo de cuenta | sí | no | — |
| Número de cuenta | `0240-2264-503` | **sí** | solo dígitos, con el cero inicial: `"02402264503"` |
| Titular | sí | **sí** | `holderName` |
| RUT del titular | `65167955-9` (sin puntos, como en el resto de la app) | **sí** | `"65167955-9"` |
| Correo | sí | **sí** | `email` |
| Monto | `formatCLP(total)` | **sí** | solo dígitos: `"13500"` (los bancos no aceptan `$` ni puntos) |

* Además, un botón **"Copiar todos los datos"** copia un bloque de texto con una línea por dato (`Banco: …`, `Tipo de cuenta: …`, etc., incluido el monto), útil para pegar en la app del banco o enviarlo por WhatsApp.
* **Copiado:** usa `navigator.clipboard.writeText`. Al copiar, el botón cambia a "Copiado" durante 2 s y se anuncia en una región `aria-live="polite"` ("Número de cuenta copiado").
* **Si el portapapeles no está disponible o falla** (navegador antiguo, contexto no seguro): el botón no desaparece; al pulsarlo se selecciona el texto del dato y se muestra "No pudimos copiar. Mantén presionado para copiar el dato.".
* El aviso ("Número de cuenta copiado" o el de error) es visible bajo la tarjeta, en un `role="status"`.
* Cada botón tiene un nombre accesible específico (`aria-label="Copiar número de cuenta"`) y cumple §11 (mínimo 44 px de alto, como los demás botones).
* Los datos usan `font-display` con `tabular-nums` para el número de cuenta, el RUT y el monto.
* Se ajusta el texto del encabezado de `PaymentStep`: "Transfiere el total a la cuenta indicada y adjunta el comprobante."

### 2.4. Términos y Condiciones

* SPEC-004 §2.4 cambia: el primer párrafo indica los datos de la cuenta, **construidos desde `bankAccount`** (no a mano), y que el comprobante debe mostrar el monto, la fecha y la cuenta de destino.
* Es un cambio sustantivo: sube `TERMS_VERSION` (`2026-12-11`) y la huella de `TC-07` en el mismo commit (SPEC-004 §4). La Política de Privacidad también sube `PRIVACY_VERSION` (`2026-12-11`), porque su texto pasa de "depósito" a "transferencia".
* **Implementado** (`TC-14`, `V-30`).

---

## 3. Envío a Make: timeout, reintento y duplicados

### 3.1. Problemas

* `fetch` no tiene timeout: con mala señal, el botón queda en "Enviando…" indefinidamente.
* Si la respuesta se pierde (timeout, corte de red) pero Make sí recibió el registro, el usuario reintenta y se crea un **registro duplicado** con un segundo QR.
* Un doble toque rápido puede disparar dos `submit()` antes de que React vuelva a renderizar el botón deshabilitado.

### 3.2. Identificador de envío (`submissionId`)

* El wizard genera un `submissionId` con `crypto.randomUUID()` **la primera vez** que se pulsa "Finalizar inscripción" y lo guarda en una `ref`.
* Se **reutiliza** en todos los reintentos, automáticos y manuales, mientras los datos no cambien.
* Si el usuario cambia cualquier dato (participantes, depositante, voucher) después de un error, se genera uno nuevo en el siguiente envío: es otra inscripción.
* Viaja en el payload (`submissionId`) y en el header `Idempotency-Key`.

### 3.3. Contrato con Make

* `MakePayload` agrega `submissionId: string` (SPEC-001 §5). `buildMakePayload` lo recibe como parámetro, así sigue siendo pura.
* **Make debe deduplicar**: si ya existe una fila con ese `submissionId` en Google Sheets, responde `2xx` sin crear otra fila ni enviar otro correo. Mientras el escenario no lo haga, `MAKE_DEDUPLICATES = false` (`submitRegistration.ts`): el reintento automático (§3.4, `AUTO_RETRY_ENABLED`) queda **desactivado** y el mensaje de error no promete que reintentar sea seguro (§3.6). Cuando Make deduplique, basta con cambiar esa constante.
* La respuesta de CORS al *preflight* debe permitir también el header `Idempotency-Key`.

### 3.4. Timeout y reintento (`submitRegistration`)

* **Timeout:** `SUBMIT_TIMEOUT_MS = 120_000`, con `AbortController`. Es largo a propósito: Make revisa la imagen del comprobante antes de responder (con 30 s se cortaban envíos que Make sí completaba), y el body pesa varios MB y se sube desde celulares.
* **Reintento automático:** como máximo **1**, tras **2 s**, solo si el error es transitorio: timeout, error de red, `408`, `429` o `5xx`. Un `4xx` distinto (por ejemplo, `401` por API key inválida o `400` por payload rechazado) **no** se reintenta.
* `submitRegistration` lanza un `SubmitError` con `kind: 'timeout' | 'network' | 'http' | 'config'` y `status?: number`, para que la UI elija el mensaje.
* Los tiempos se inyectan como parámetros (con los valores por defecto anteriores) para poder probarlos con *fake timers*.

### 3.5. Bloqueo de envíos duplicados (wizard)

* `submit()` usa una `ref` síncrona `inFlight`: si vale `true`, retorna sin hacer nada. Se pone en `true` antes de cualquier `await` y en `false` en el `finally`.
* El botón sigue deshabilitado mientras `submissionStatus === 'submitting'`, y también "Anterior".
* Tras el éxito, el wizard ya no puede volver a enviar (se muestra `SuccessScreen`).

### 3.6. Mensajes de error

| `kind` | Mensaje |
| --- | --- |
| `timeout` / `network` / `http` 408 | "No pudimos confirmar el envío. Revisa tu conexión y vuelve a intentarlo." (+ "si ya se había recibido, no se duplicará" solo si `MAKE_DEDUPLICATES`) |
| `http` 409 | "Este comprobante ya se usó en otra inscripción. Sube el comprobante de tu propia transferencia." Make responde `409` cuando el voucher ya figura en otra inscripción. Al cambiar el comprobante se genera un `submissionId` nuevo (§3.2) |
| `http` 4xx (salvo 408, 409 y 429) | "La inscripción fue rechazada. Escríbenos a `organization.privacyEmail`." |
| `http` 429 / 5xx | "El servicio no está disponible en este momento. Vuelve a intentarlo en unos minutos." |
| `config` | "La inscripción no está disponible. Escríbenos a `organization.privacyEmail`." |

En todos los casos se conservan los datos del formulario (SPEC-002 §4.2).

### 3.7. Pantalla de espera (`SubmittingOverlay`)

Mientras `submissionStatus === 'submitting'`, una capa cubre **toda la pantalla** y bloquea cualquier interacción hasta que llega la respuesta, el timeout o el error final (incluido el reintento automático de §3.4).

* **Implementación:** un `<dialog>` nativo abierto con `showModal()`. El navegador vuelve *inert* todo lo demás (no se puede hacer clic, tabular ni leer con lector de pantalla fuera de la capa) y lo muestra en la *top layer*, por encima de cualquier `z-index`. No se necesita un *focus trap* manual.
* **Fondo:** `::backdrop` con `bg-ink/70` (el navy de la paleta, translúcido) en lugar de negro o gris puro, para que se mantenga la identidad visual.
* **Contenido**, en una tarjeta blanca centrada:
  * un indicador giratorio con `aria-hidden="true"`. Con `prefers-reduced-motion: reduce` no gira y se muestra estático (`motion-safe:animate-spin`);
  * título "Enviando tu inscripción…";
  * texto "No cierres ni recargues esta página.";
  * a los **10 s** se agrega "Revisar tu comprobante puede tardar hasta 2 minutos.";
  * durante el reintento automático, el título cambia a "Reintentando el envío…".
* **Accesibilidad:** el `<dialog>` tiene `aria-labelledby` (el título) y `aria-describedby` (el texto). El foco queda en la tarjeta (`tabIndex={-1}`), no en un botón. Los cambios de texto se anuncian con `aria-live="polite"`.
* **No se puede cerrar:** el evento `cancel` (tecla `Escape`) se cancela con `preventDefault()`. No hay botón de cerrar ni de cancelar: abortar a mitad de camino no evita que Make reciba el registro y solo genera dudas.
* **Salir de la página:** mientras está abierta, un `beforeunload` pide confirmación al navegador si el usuario intenta cerrar o recargar.
* **Al terminar:** se cierra con `close()`. Con éxito se muestra `SuccessScreen`; con error, el foco va al mensaje de error de §3.6 (`role="alert"`), no a la parte de arriba de la página.
* El botón "Finalizar inscripción" sigue cambiando a "Enviando…" y la `ref` `inFlight` de §3.5 se mantiene: la capa es una protección **adicional**, no la única.
* **Componente:** `src/components/SubmittingOverlay.tsx`, con la prop `retrying: boolean`. `RegistrationWizard` lo monta solo mientras envía: se abre al montarse y se cierra al desmontarse. Si el navegador lo cierra igual (Chrome cierra con un segundo `Escape` sin interacción entre medio), el evento `close` lo vuelve a abrir. jsdom no implementa `showModal`; `src/test/setup.ts` lo simula.

---

## 4. Tamaño del voucher

### 4.1. Problema

Un voucher de 5 MB viaja como ~6,7 MB de base64 dentro del JSON. Eso alarga la subida en celulares (y el riesgo de timeout de §3) y puede superar el límite de tamaño del webhook de Make (§12, D-3).

### 4.2. Compresión en el navegador

* Nueva función de infraestructura `compressVoucher(file: File): Promise<File>`:
  * Si el archivo pesa **≤ 1 MB**, lo devuelve sin cambios.
  * Si no, lo dibuja en un `canvas` con el lado mayor limitado a **2000 px** y lo exporta a **JPEG calidad 0,85**.
  * Si el resultado no pesa menos que el original o falla la decodificación, devuelve el original.
* El wizard la llama antes de `fileToDataUrl`. `validateVoucher` sigue validando el **archivo original** (tipo y ≤ 5 MB, SPEC-001 §3.8).
* `voucherMimeType` sale de la data URL resultante, así que un PNG comprimido viaja como `image/jpeg` y sigue coincidiendo con `voucher`.
* El texto del comprobante debe seguir siendo legible: 2000 px es suficiente para una captura de pantalla de una transferencia. Se verifica a mano con vouchers reales antes de publicar (§14).

---

## 5. RUT: rechazar ceros y valores demasiado bajos

* `0-0` y `00000000-0` hoy son válidos porque Módulo 11 da `0`.
* **Nueva regla en `validateRut`:** el cuerpo, como número, debe ser **≥ `MIN_RUT_BODY = 1_000_000`**. Esto rechaza también cualquier cuerpo compuesto solo de ceros.
* Los ceros a la izquierda no cuentan: `"01.000.000-?"` se evalúa como `1000000`.
* `formatRut` no cambia: sigue formateando aunque el RUT sea inválido.
* El mensaje de error sigue siendo `"RUT inválido"`.
* Los fixtures de `testUtils.ts` (`12.345.678-5` y `10.000.013-K`) ya cumplen la regla.

> Riesgo aceptado: personas muy mayores pueden tener un RUT menor a 1.000.000. Si aparece un caso, se inscribe por la tesorería.

---

## 6. Correo: dominio superior y sugerencia de errores de tipeo

### 6.1. Validación más estricta

* `validateEmail` exige que el **dominio de primer nivel tenga al menos 2 letras** (`[A-Za-z]{2,}` al final). `a@b.c` deja de ser válido; `a@b.cl` y `a@dominio.museum` lo siguen siendo.
* Tampoco se aceptan etiquetas del dominio que empiecen o terminen en guion (`a@-gmail.com`).

### 6.2. "¿Quisiste decir…?"

`a@gmial.com` es sintácticamente válido, así que no se bloquea: se **sugiere** la corrección.

* **Firma:** `getEmailTypoSuggestion(email: string, domains?: readonly string[]): string | null` en `emailSuggestions.ts`, con `DEFAULT_EMAIL_DOMAINS` por defecto.
* Devuelve el correo corregido si el dominio escrito **no** está en la lista y el dominio **más cercano** está a **distancia de edición ≤ 2** (Damerau-Levenshtein, variante OSA, que cuenta una transposición como 1). Si hay empate en la menor distancia o no hay ninguno cercano, devuelve `null`.
* No distingue mayúsculas y conserva la parte local como se escribió (igual que `getEmailSuggestions`).
* Ejemplos: `gmial.com`, `gmal.com`, `gmail.co`, `hotmial.com`, `outlok.com` → sugerencia; `gmail.com`, `empresa.cl` → `null`.
* **UI (`EmailAutocompleteInput`):** al salir del campo (`blur`), si hay sugerencia, se muestra debajo del input "¿Quisiste decir **juan@gmail.com**?" como un botón que reemplaza el valor al pulsarlo. Se anuncia con `aria-live="polite"`. **No es un error** ni impide avanzar.

---

## 7. `getFare` con edades inválidas

* `getFare(age)` lanza `RangeError` si `age` no es un entero entre `0` y `120` (`Number.isInteger` falso, negativo, mayor a 120 o `NaN`). Los límites son las mismas constantes que usa la validación de edad (SPEC-001 §3.5); si no existen como constantes, se extraen a `participant.ts`.
* La UI no cambia: `calculateRegistrationSummary` solo recibe participantes ya validados.

---

## 8. Eliminar participante con "Deshacer"

* Al pulsar "Eliminar participante", se elimina de inmediato y se navega al anterior (SPEC-002 §3.4, sin cambios).
* Se muestra un aviso en la parte superior del step: "Eliminaste a **{nombre completo}**." con un botón **"Deshacer"**. Si el participante no tenía nombre: "Eliminaste al participante {n}."
* **Sin temporizador** (cumple WCAG 2.2.1): el aviso permanece hasta la siguiente acción del usuario que cambie el wizard (navegar, agregar, eliminar a otro o finalizar). Así no hay que leer y reaccionar en unos segundos.
* "Deshacer" reinserta al participante **en su posición original** con todos sus datos, conserva su `id` (y por tanto los errores revelados) y navega a su step, con el foco en `Nombre`.
* Solo se puede deshacer la **última** eliminación.
* El aviso usa `role="status"`. Tras eliminar, el foco va a `Nombre` del participante anterior (regla de auto-focus de SPEC-002 §3.1), no al botón "Deshacer".

---

## 9. Mensaje al llegar al máximo

* En el último participante, cuando `participants.length === MAX_PARTICIPANTS`, en lugar del botón "Agregar otro participante" se muestra el texto "Máximo {MAX_PARTICIPANTS} personas por inscripción. Si son más, haz otra inscripción."
* El número sale de la constante, no se escribe a mano.
* Es texto informativo (`text-muted`), no un botón deshabilitado.

---

## 10. Correo en la pantalla final

* `SuccessScreen` usa `break-all`, que corta el correo en cualquier letra incluso cuando cabe. Se reemplaza por `[overflow-wrap:anywhere]`, que solo corta si no hay espacio.
* El correo se muestra en su propia línea, después de "enviaremos la entrada con el código QR a:".
* A 320 px de ancho no hay scroll horizontal (verificación manual, §14).

---

## 11. Objetivos táctiles

* Los `input` de tipo `radio` (`Field.tsx`) pasan de `size-5` (20 px) a **`size-6` (24 px)**, el mínimo de WCAG 2.2 (2.5.8). Las casillas de `ConsentFields.tsx` ya eran `size-6`.
* La zona clicable sigue siendo toda la etiqueta (`min-h-12` en los radios). Las casillas de consentimiento deben envolver el texto en el `label` para que toda la fila active la casilla.
* Los botones de texto (`textButton`, `dangerTextButton`) mantienen `min-h-11`.

---

## 12. Decisiones abiertas

| ID | Decisión | Responsable | Propuesta |
| --- | --- | --- | --- |
| D-1 | Datos de la cuenta: banco, tipo, número, titular, RUT y correo | Tesorería | **Resuelta** (§2.2): Banco de Chile, Cuenta Corriente 0240-2264-503 |
| D-6 | Color del fondo de la pantalla de espera | Equipo | **Resuelta** (§3.7): navy de la paleta (`ink/70`) |
| D-5 | ¿El titular registrado en el banco incluye "de La Florida", como `organization.legalName`? | Tesorería | **Resuelta** (§2.2): sí, el titular es `organization.legalName` |
| D-2 | ¿El escenario de Make deduplica por `submissionId`? | Quien mantiene Make | Sí; hasta entonces `AUTO_RETRY_ENABLED = false` |
| D-3 | Límite real de tamaño del webhook de Make en el plan contratado | Quien mantiene Make | Confirmar; la compresión de §4 deja el body muy por debajo de cualquier límite razonable |
| D-4 | ¿Se agrega el monto a copiar con o sin formato? | Tesorería | Solo dígitos (§2.3) |

---

## 13. Matriz de Casos de Prueba (TDD)

### 13.1. Dominio (se agregan a SPEC-001 §6)

| ID | Módulo | Escenario | Entrada | Resultado esperado |
| --- | --- | --- | --- | --- |
| `T-07` | Tarifa | Edad negativa | `-1` | lanza `RangeError` |
| `T-08` | Tarifa | Edad decimal / `NaN` / mayor a 120 | `5.5` / `NaN` / `121` | lanza `RangeError` |
| `V-26` | RUT | Solo ceros | `"0-0"` / `"00000000-0"` | `false` |
| `V-27` | RUT | Límite del mínimo | cuerpo `999999` y `1000000`, cada uno con su dígito verificador correcto | `false` / `true` |
| `V-28` | Email | Dominio superior de 1 letra | `"a@b.c"` | `false`; `"a@b.cl"` es `true` |
| `V-29` | Email | Etiqueta con guion al borde | `"a@-gmail.com"` | `false` |
| `V-30` | Organización | Datos de la cuenta completos | `bankAccount` | ningún campo vacío ni con `TODO`/`XXXX`; `holderName` es igual a `organization.legalName`; `holderRut` pasa `validateRut` y es igual a `organization.rut`; `email` es igual a `organization.privacyEmail` |
| `A-06` | Typo | Transposición | `"juan@gmial.com"` | `"juan@gmail.com"` |
| `A-07` | Typo | Letra faltante / extensión cortada | `"juan@hotmal.com"` / `"juan@gmail.co"` | `"juan@hotmail.com"` / `"juan@gmail.com"` |
| `A-08` | Typo | Dominio correcto o desconocido | `"juan@gmail.com"` / `"juan@iglesia.cl"` | `null` |
| `A-09` | Typo | Mayúsculas | `"JUAN@GMIAL.COM"` | `"JUAN@gmail.com"` |
| `P-06` | Payload | Identificador de envío | `submissionId: "abc"` | `payload.submissionId === "abc"` |

### 13.2. Infraestructura

| ID | Unidad | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `U-18` | `submitRegistration` | La respuesta no llega en 120 s (*fake timers*) | Aborta la petición y lanza `SubmitError` con `kind: 'timeout'` |
| `U-19` | `submitRegistration` | Primer intento `503`, segundo `200`, con reintento activo | Dos `fetch` con el **mismo** `Idempotency-Key`, separados por 2 s; resuelve |
| `U-20` | `submitRegistration` | Respuesta `401` | Un solo `fetch`; lanza `SubmitError` `kind: 'http'`, `status: 401` |
| `U-21` | `submitRegistration` | Headers | Incluye `Idempotency-Key` igual a `payload.submissionId` |
| `U-22` | `compressVoucher` | Archivo de 800 KB / de 4 MB | Devuelve el mismo archivo / un JPEG más liviano con lado mayor ≤ 2000 px (con `canvas` simulado) |

### 13.3. UI (se agregan a SPEC-002 §5)

| ID | Componente / flujo | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `U-23` | `PaymentStep` | Llegar al pago | Muestra banco, tipo, número de cuenta, titular, RUT, correo y monto desde `bankAccount` |
| `U-24` | `BankTransferDetails` | Clic en "Copiar número de cuenta" | Se ve `0240-2264-503` y `clipboard.writeText` recibe `"02402264503"`; el botón muestra "Copiado" y se anuncia en `aria-live` |
| `U-25` | `BankTransferDetails` | Copiar monto con total `13500` | Copia `"13500"`, sin `$` ni puntos |
| `U-26` | `BankTransferDetails` | `clipboard` no disponible o rechaza | No se rompe; muestra "Mantén presionado para copiar" |
| `U-27` | `RegistrationWizard` | Doble clic rápido en "Finalizar inscripción" | Un solo `POST` |
| `U-28` | `RegistrationWizard` | Error y luego "Finalizar" sin cambiar datos | El segundo `POST` lleva el **mismo** `submissionId` |
| `U-29` | `RegistrationWizard` | Error, se cambia el depositante y se reintenta | El `POST` lleva un `submissionId` **distinto** |
| `U-30` | `PaymentStep` | Error `timeout` / `401` | Muestra el mensaje correspondiente de §3.6 y conserva los datos |
| `U-31` | `RegistrationWizard` | Eliminar al participante 3 de 4 y pulsar "Deshacer" | Vuelven a ser 4, el participante 3 está en su posición con sus datos y el foco en su `Nombre` |
| `U-32` | `RegistrationWizard` | Eliminar y luego navegar | El aviso "Deshacer" desaparece |
| `U-33` | `ParticipantStep` | 5 participantes, en el último | No hay botón de agregar y se ve "Máximo 5 personas por inscripción" |
| `U-34` | `EmailAutocompleteInput` | Escribir `"juan@gmial.com"` y salir del campo | Muestra "¿Quisiste decir juan@gmail.com?"; al pulsarlo, el input queda con `juan@gmail.com`; no hay error de validación |
| `U-35` | `SuccessScreen` | Correo largo | El correo no usa `break-all` (clase `[overflow-wrap:anywhere]`) |
| `U-36` | `Field` / `ConsentFields` | Tamaño de controles | Radios y casillas tienen la clase `size-6` |
| `U-37` | `RegistrationWizard` | Pulsar "Finalizar inscripción" con todo válido | Se abre un `dialog` modal con "Enviando tu inscripción…" mientras el `POST` está pendiente |
| `U-38` | `SubmittingOverlay` | `Escape` durante el envío | El diálogo sigue abierto |
| `U-39` | `SubmittingOverlay` | El envío tarda más de 10 s (*fake timers*) | Aparece "Revisar tu comprobante puede tardar hasta 2 minutos." |
| `U-40` | `RegistrationWizard` | El envío termina en error | El diálogo se cierra, se muestra el error y tiene el foco; los datos se conservan |
| `U-41` | `RegistrationWizard` | Durante el envío | Hay un listener de `beforeunload` que llama a `preventDefault()`; al terminar se quita |
| `U-49` | `toSubmissionErrorReason` | `SubmitError` `http` 409 | `voucher_used` |
| `U-50` | `RegistrationWizard` | Make responde 409; el usuario sube otro comprobante y reenvía | Alerta "Este comprobante ya se usó en otra inscripción." (no la de "rechazada"), los datos se conservan y el segundo envío lleva otro `submissionId` |

### 13.4. Términos (se agregan a SPEC-004 §5)

| ID | Unidad | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `TC-14` | `termsAndConditions` | Datos de pago | La sección `pago` habla de transferencia (no de depósito) y lista titular, RUT, banco, tipo, número de cuenta y correo tomados de `bankAccount` |

---

## 14. Criterios de Aceptación (Definition of Done)

1. Todos los tests de §13 y los existentes de SPEC-001 a SPEC-004 pasan en verde (`pnpm test:run`), y `pnpm lint` y `pnpm build` no fallan.
2. D-1 está resuelta y `V-30` pasa con datos reales.
3. `termsAndConditions.version` y la huella de `TC-07` están actualizadas.
4. Verificación manual en un celular real:
   * copiar cada dato y pegarlo en la app del banco;
   * enviar un voucher real de > 1 MB y confirmar que llega legible a Make;
   * con la red cortada, el envío termina en error en ≤ 120 s, sin quedar colgado;
   * la pantalla final a 320 px no tiene scroll horizontal.
5. El escenario de Make acepta el header `Idempotency-Key` en el *preflight* y, si D-2 se resolvió, deduplica por `submissionId`.

---

## 15. Cambios a otros specs al aprobar este

| Spec / archivo | Cambio |
| --- | --- |
| SPEC-001 §2.1 | `getFare` lanza `RangeError` con edades fuera de rango |
| SPEC-001 §3.1 | Regla `MIN_RUT_BODY` |
| SPEC-001 §3.2 | Dominio superior de al menos 2 letras |
| SPEC-001 §4 | Nueva función `getEmailTypoSuggestion` |
| SPEC-001 §5 | `submissionId` en `buildMakePayload` y `MakePayload` |
| SPEC-001 §6 | Filas de §13.1 |
| SPEC-002 §2.3 | Mensaje de máximo y "Deshacer" al eliminar |
| SPEC-002 §2.5 | `BankTransferDetails` y compresión del voucher |
| SPEC-002 §3 | Reglas 4 (deshacer) y nueva regla de sugerencia de correo |
| SPEC-002 §4 | `submissionId`, `Idempotency-Key`, timeout, reintento, mensajes de error y pantalla de espera `SubmittingOverlay` |
| SPEC-002 §5 | Filas de §13.2 y §13.3 |
| SPEC-004 §2.4, §5 | Datos de la cuenta desde `bankAccount`; `TC-14` |
| `CLAUDE.md` | Mencionar SPEC-005, `compressVoucher` en `infra/` y `submissionId` en el contrato con Make |
