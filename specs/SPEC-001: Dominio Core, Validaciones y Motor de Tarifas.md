# SPEC-001: Dominio Core, Validaciones y Motor de Tarifas

* **Estado:** Actualizado para revisión (SDD), v4 (RUT mínimo, correo más estricto, sugerencia de typos, `getFare` estricto y `submissionId`, SPEC-005)
* **Capa:** Lógica de dominio (TypeScript puro, desacoplado de React/UI y del DOM)
* **Metodología:** TDD (Vitest)
* **Ver también:** `SPEC-003` (define `ConsentRecord`, `validateConsent` y `buildConsentRecord` en `src/domain/consent.ts`)

---

## 1. Tipos del Dominio

Los identificadores del código (tipos, campos y funciones) van en **inglés**. Los textos visibles para el usuario (labels y mensajes de error) y los valores de `Sex` van en español.

```ts
/** Values sent as-is to Make. */
export type Sex = 'femenino' | 'masculino'

export interface Participant {
  id: string                     // local identifier
  firstName: string
  lastName: string
  rut: string                    // as typed by the user; normalized on validation/submission
  sex: Sex | ''                  // '' = not selected
  age: number | null             // integer; null = not entered; under 1 year old = 0
  email: string                  // '' = empty
  phone: string                  // '' = empty
  needsTransport: boolean | null // null = not answered (required: explicit Yes / No)
  isPrincipal: boolean
}

export interface PaymentData {
  depositMadeBy: string
  voucher: File | null
}

export type ParticipantField = Exclude<keyof Participant, 'id' | 'isPrincipal'>
export type ParticipantErrors = Partial<Record<ParticipantField, string>>
```

* `needsTransport` es `boolean | null` porque el campo es obligatorio: el usuario debe elegir explícitamente **Sí** o **No**. Un checkbox desmarcado no cuenta como respuesta.
* `createEmptyParticipant(id: string, isPrincipal: boolean): Participant` crea un participante con todos los campos vacíos y sin respuestas preseleccionadas.

---

## 2. Motor de Tarifas

### 2.1. Tarifa por edad

* **Firma:** `getFare(age: number): number`
* **Reglas** (montos en CLP, enteros):

| Rango de edad | Tarifa |
| --- | --- |
| 0 a 5 años | `0` |
| 6 a 10 años | `4500` |
| 11 años en adelante | `9000` |

* Lanza `RangeError` si `age` no es un entero entre `0` y `MAX_AGE` (120): negativos, decimales, `NaN` o mayores a 120 (SPEC-005 §7).

### 2.2. Resumen del registro

* **Firma:** `calculateRegistrationSummary(participants: Participant[]): RegistrationSummary`

```ts
export interface RegistrationSummary {
  items: { id: string; fullName: string; age: number; fare: number }[]
  total: number // integer CLP, sum of fares
}
```

* Se llama solo con participantes ya validados (`age` no nula).
* `fullName` = `getFullName(p)` = `` `${firstName.trim()} ${lastName.trim()}` ``.

---

## 3. Validaciones y Normalización

### 3.1. RUT chileno

* **Firmas:**
  * `normalizeRut(rut: string): string`: quita puntos, guiones y espacios, pasa la `k` a mayúscula y devuelve `"12345678-5"`.
  * `formatRut(rut: string): string`: formato de visualización **`26905429-8`** (sin puntos, con guion antes del dígito verificador). Si el usuario no escribió el guion, lo agrega (`"269054298"` → `"26905429-8"`). Formatea aunque el dígito verificador sea incorrecto, para que el error se entienda. Si la entrada no tiene forma de RUT (1 a 8 dígitos + dígito verificador), la devuelve sin cambios.
  * `validateRut(rut: string): boolean`
* **Reglas:**
  * Normaliza antes de validar.
  * Acepta como dígito verificador un número (`0-9`) o `K`/`k`.
  * Valida el dígito verificador con el algoritmo **Módulo 11**.
  * Retorna `false` si el RUT está vacío, tiene un largo inválido o el dígito verificador no coincide.
  * El cuerpo, como número, debe ser **≥ `MIN_RUT_BODY` (1.000.000)**: se rechazan `0-0`, `00000000-0` y RUT demasiado bajos (SPEC-005 §5). Los ceros a la izquierda no cuentan.

### 3.2. Correo electrónico

* **Firma:** `validateEmail(email: string): boolean`
* Valida la estructura estándar `usuario@dominio.ext`, sin espacios y con un dominio que tenga extensión.
* El dominio de primer nivel tiene **al menos 2 letras** (`a@b.c` es inválido) y ninguna etiqueta del dominio empieza ni termina en guion (SPEC-005 §6.1).
* **Participante principal:** el correo es obligatorio y debe pasar `validateEmail`.
* **Participantes adicionales:** el correo es opcional. Si está vacío es válido; si tiene texto, debe pasar `validateEmail`.

### 3.3. Teléfono

* **Firmas:**
  * `normalizePhone(phone: string): string`: devuelve el formato canónico `+569XXXXXXXX`, sin espacios.
  * `formatPhone(phone: string): string`: devuelve el formato de visualización `+56 9 XXXX XXXX`.
  * `validatePhone(phone: string): boolean`
* **Reglas de normalización (autocompletado del `+56`):**
  * Quita espacios, guiones y paréntesis.
  * Si el número empieza con `9` y tiene 9 dígitos, antepone `+56` (`"912345678"` → `"+56912345678"`).
  * Si empieza con `56`, antepone `+` (`"56912345678"` → `"+56912345678"`).
  * Si ya empieza con `+56`, lo deja tal cual.
* **Validación:** después de normalizar, el número debe cumplir `/^\+569\d{8}$/`.
* **Obligatoriedad:** es obligatorio para el principal. Para los adicionales es opcional, con la misma regla que el correo (vacío es válido; si tiene texto, debe ser un teléfono válido).

### 3.4. Nombre y apellido

* Cada campo es obligatorio y se valida después de aplicar `trim()`.
* Largo: entre 1 y **250** caracteres.

### 3.5. Edad

* Obligatoria. Debe ser un **entero** entre `0` y `120`.
* A un menor de 1 año se le ingresa `0`.
* Se rechazan los decimales, los negativos y `null`.

### 3.6. Sexo

* Obligatorio. Valores permitidos: `'femenino'` o `'masculino'`.

### 3.7. Validación de participante

* **Firma:** `validateParticipant(p: Participant, otherRuts: string[]): ParticipantErrors`
* Devuelve un objeto con un mensaje en español por cada campo inválido. Un objeto vacío (`{}`) significa que el participante es válido.
* `otherRuts` son los RUT de los **demás** participantes del registro. Si `normalizeRut(p.rut)` coincide con alguno de ellos normalizado, el error de `rut` es `"Este RUT ya fue ingresado en este registro"`.
* El correo y el teléfono son obligatorios u opcionales según `p.isPrincipal`.
* `needsTransport === null` produce un error.
* **El participante principal debe ser mayor de edad** (`MIN_PRINCIPAL_AGE = 18`): si `p.isPrincipal` y `p.age < 18`, el error de `age` es `"El participante principal debe ser mayor de edad (18 años o más)"`. Los adicionales pueden ser menores. Un menor no puede inscribirse solo.
* `MAX_PARTICIPANTS = 5` se exporta desde `participant.ts` y lo usan el wizard y los Términos y Condiciones.

### 3.8. Voucher

* **Firma:** `validateVoucher(file: File | null): string | null`. Devuelve un mensaje de error, o `null` si el archivo es válido.
* Es obligatorio.
* Tipos permitidos: `image/png` e `image/jpeg` (extensiones `.png`, `.jpg`, `.jpeg`).
* Tamaño máximo: **5 MB** (`file.size <= 5 * 1024 * 1024` bytes), medido sobre el archivo original antes de codificarlo en base64. En base64 queda en unos ~6,7 MB.

---

## 4. Motor de Autocompletado de Correo

* **Firma:** `getEmailSuggestions(input: string, domains?: string[]): string[]`
* **Dominios por defecto:** `['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'icloud.com', 'live.com']`. Se pueden reemplazar por parámetro.
* **Reglas:**
  * Si el `input` no contiene `@`, retorna `[]`.
  * Si el `input` termina en `@` (`"juan@"`), retorna todos los dominios concatenados (`["juan@gmail.com", "juan@hotmail.com", ...]`).
  * Si el `input` tiene texto después del `@` (`"juan@gm"`), retorna solo los dominios que empiezan con ese prefijo.
  * Si el `input` ya coincide exactamente con una opción completa, retorna `[]`.
  * **No distingue mayúsculas:** el prefijo y la coincidencia exacta se comparan en minúsculas. La parte antes del `@` se conserva tal como la escribió el usuario (`"JOSE@GM"` → `["JOSE@gmail.com"]`).

---

### 4.1. Sugerencia de errores de tipeo

* **Firma:** `getEmailTypoSuggestion(email: string, domains?: readonly string[]): string | null`
* Si el dominio escrito no está en la lista, busca el dominio con **menor distancia de edición** (Damerau-Levenshtein, variante OSA, que cuenta una transposición como 1). Si esa distancia es **≤ 2** y no hay empate, devuelve el correo corregido; si no, `null`.
* No distingue mayúsculas y conserva la parte local tal como se escribió.
* Es una sugerencia, no una validación: `"juan@gmial.com"` sigue siendo un correo válido (SPEC-005 §6.2).

---

## 5. Construcción del Payload para Make

* **Firma:** `buildMakePayload(participants: Participant[], payment: Pick<PaymentData, 'depositMadeBy'>, voucherDataUrl: string, consent: ConsentRecord, submissionId: string): MakePayload`
* `ConsentRecord` se importa con `import type` desde `consent.ts` (SPEC-003 §5). El dominio sigue sin imports de React ni del DOM.
* Es una función pura. La conversión del `File` a data URL ocurre en la capa de infraestructura (SPEC-002 §4).

```ts
export interface MakePayload {
  submissionId: string    // UUID generated once per registration; reused on retries so Make can deduplicate (SPEC-005 §3.2)
  depositMadeBy: string   // payment.depositMadeBy.trim()
  voucher: string         // data URL: "data:image/png;base64,..." or "data:image/jpeg;base64,..."
  voucherMimeType: string // "image/png" | "image/jpeg"; taken from the voucher data URL, so it always matches `voucher`
  consent: ConsentRecord  // evidence of acceptance: { privacyVersion, termsVersion, acceptedAt, imagesAuthorized } (SPEC-003 §5)
  participants: {
    nameAndLastName: string       // getFullName(p)
    rut: string                   // normalizeRut → "12345678-5"
    age: number
    sex: Sex                      // 'femenino' | 'masculino'
    phone: string                 // normalizePhone → "+56912345678"; if empty, the principal's phone
    email: string                 // trimmed; if empty, the principal's email
    needsTransport: boolean
    is_contact_principal: boolean // = isPrincipal
  }[]
}
```

* El arreglo `participants` mantiene el orden del wizard, con el participante principal primero.
* **Contacto heredado del principal:** el correo y el teléfono son opcionales en los adicionales (§3), pero en el payload ningún participante va sin contacto. Si un adicional dejó vacío el teléfono, se envía el teléfono (normalizado) del principal; si dejó vacío el correo, se envía el correo del principal. Cada campo se resuelve por separado: un adicional con correo propio y sin teléfono conserva su correo y hereda el teléfono. El formulario no cambia: los campos siguen vacíos en el wizard.
* **El monto no se envía.** La SPA lo calcula con `calculateRegistrationSummary` solo para mostrarlo al usuario. Make debe recalcularlo a partir de las edades y las tarifas vigentes para validar el pago.
* `voucherMimeType` se obtiene de la propia data URL (`data:<mimetype>;base64,...`). Si `voucherDataUrl` no tiene ese formato, `buildMakePayload` lanza un error.
* `consent` se copia **tal cual** a la salida: `buildMakePayload` no valida ni reescribe sus campos. La validación de las casillas es responsabilidad de `validateConsent` (SPEC-003 §5).

---

## 6. Matriz de Casos de Prueba (TDD)

| ID | Módulo | Escenario | Entrada | Resultado esperado |
| --- | --- | --- | --- | --- |
| `T-01` | Tarifa | Límite inferior gratis | `0` | `0` |
| `T-02` | Tarifa | Fin del tramo gratis | `5` | `0` |
| `T-03` | Tarifa | Inicio del tramo infantil | `6` | `4500` |
| `T-04` | Tarifa | Fin del tramo infantil | `10` | `4500` |
| `T-05` | Tarifa | Inicio del tramo adulto | `11` | `9000` |
| `T-07` | Tarifa | Edad negativa | `-1` | lanza `RangeError` |
| `T-08` | Tarifa | Edad decimal / `NaN` / mayor a 120 | `5.5` / `NaN` / `121` | lanza `RangeError` |
| `T-06` | Resumen | Grupo mixto | edades `[35, 8, 3]` | `total = 13500`, 3 items con su tarifa |
| `V-01` | RUT | Válido con formato | `"12.345.678-5"` | `true` |
| `V-02` | RUT | Válido sin puntos ni guion y con `k` | `"10000013k"` | `true` |
| `V-03` | RUT | Dígito verificador incorrecto | `"12.345.678-9"` | `false` |
| `V-04` | RUT | Normalización | `"10.000.013-k"` | `"10000013-K"` |
| `V-23` | RUT | Formato sin guion | `"269054298"` / `"10000013k"` | `formatRut` → `"26905429-8"` / `"10000013-K"` |
| `V-24` | RUT | Formato con puntos o ya formateado | `"26.905.429-8"` / `"26905429-8"` | `"26905429-8"` |
| `V-05` | Email | Correo válido | `"usuario@gmail.com"` | `true` |
| `V-06` | Email | Correo mal formado | `"usuario@gmail"` / `"usuario@.com"` | `false` |
| `V-07` | Email | Adicional vacío vs. inválido | `""` / `"mal-correo"` | `""` es válido; `"mal-correo"` da error |
| `V-08` | Teléfono | Autocompletado del `+56` | `"9 1234 5678"` | `normalizePhone` → `"+56912345678"` |
| `V-09` | Teléfono | Ya trae `+56` | `"+56 9 1234 5678"` | `"+56912345678"`, válido |
| `V-10` | Teléfono | Número inválido | `"12345"` / `"+56 2 2123 4567"` | `false` |
| `V-11` | Teléfono | Principal vacío vs. adicional vacío | `""` | principal da error; adicional es válido |
| `V-12` | Nombre | Largo máximo | 250 chars / 251 chars | válido / error |
| `V-13` | Nombre | Solo espacios | `"   "` | error |
| `V-14` | Edad | Bebé menor de 1 año | `0` | válido |
| `V-15` | Edad | Decimal / negativo / nulo | `2.5` / `-1` / `null` | error |
| `V-16` | Sexo | Sin seleccionar | `''` | error |
| `V-17` | Participante | RUT duplicado en el registro | `rut "12.345.678-5"`, `otherRuts ["123456785"]` | error de `rut` |
| `V-18` | Participante | Transporte sin responder | `needsTransport: null` | error de `needsTransport` |
| `V-19` | Participante | Participante válido completo | todos los campos OK | `{}` |
| `V-20` | Voucher | Tipo permitido | `image/jpeg` | `null` |
| `V-21` | Voucher | Tipo no permitido / ausente | `application/pdf` / `null` | mensaje de error |
| `V-22` | Voucher | Límite de tamaño | `image/png` de exactamente 5 MB / de 5 MB + 1 byte | `null` / mensaje de error |
| `V-25` | Participante | Principal menor de edad | principal con edad `17` / `18`; adicional con edad `8` | error de `age` / válido; el adicional es válido |
| `V-26` | RUT | Solo ceros | `"0-0"` / `"00000000-0"` | `false` |
| `V-27` | RUT | Límite del mínimo | `"999999-K"` / `"1000000-9"` | `false` / `true` |
| `V-28` | Email | Dominio superior de 1 letra | `"a@b.c"` / `"a@b.cl"` | `false` / `true` |
| `V-29` | Email | Etiqueta con guion al borde | `"a@-gmail.com"` | `false` |
| `V-30` | Organización | Datos de la cuenta completos | `bankAccount` | sin vacíos ni placeholders; titular, RUT y correo iguales a `organization` |
| `V-31` | Transporte | Bus lleno | `isBusFull(64)` / `(65)` / `(null)` | `false` / `true` / `false` (SPEC-006) |
| `V-32` | Transporte | Quién puede pedir bus con el bus lleno | `canRequestTransport(5, true)` / `(6, true)` / `(null, true)` | `true` / `false` / `false` (SPEC-006) |
| `V-33` | Participante | "Sí" con el bus lleno | 30 años, `needsTransport: true`, `{ busFull: true }` | error `BUS_FULL_ERROR`; un menor de 6 no tiene error (SPEC-006) |
| `A-01` | Autocomplete | Sin `@` | `"jose"` | `[]` |
| `A-02` | Autocomplete | Recién escrito el `@` | `"jose@"` | todos los dominios (`"jose@gmail.com"`, `"jose@yahoo.com"`, …) |
| `A-03` | Autocomplete | Filtro parcial | `"jose@ya"` | `["jose@yahoo.com"]` |
| `A-04` | Autocomplete | Dominio ya completo | `"jose@gmail.com"` | `[]` |
| `A-05` | Autocomplete | Mayúsculas | `"JOSE@GM"` | `["JOSE@gmail.com"]` |
| `A-06` | Typo | Transposición | `"juan@gmial.com"` | `"juan@gmail.com"` |
| `A-07` | Typo | Letra faltante / extensión cortada | `"juan@hotmal.com"` / `"juan@gmail.co"` | `"juan@hotmail.com"` / `"juan@gmail.com"` |
| `A-08` | Typo | Dominio correcto o desconocido | `"juan@gmail.com"` / `"juan@iglesia.cl"` | `null` |
| `A-09` | Typo | Mayúsculas | `"JUAN@GMIAL.COM"` | `"JUAN@gmail.com"` |
| `P-01` | Payload | Mapeo completo | principal + 1 adicional sin correo ni teléfono | claves `submissionId`, `depositMadeBy`, `voucher`, `voucherMimeType`, `consent`, `participants`; el adicional va con el `email` y el `phone` del principal y `is_contact_principal: false` |
| `P-02` | Payload | Normalización en el envío | rut `"12.345.678-5"`, teléfono `"912345678"` | `rut: "12345678-5"`, `phone: "+56912345678"` |
| `P-03` | Payload | Mimetype del voucher | data URL `image/png` / `image/jpeg` | `voucherMimeType` es `"image/png"` / `"image/jpeg"` |
| `P-04` | Payload | Voucher que no es data URL base64 | `"no-es-una-data-url"` | lanza un error |
| `P-05` | Payload | El monto no viaja | cualquier registro | el payload no tiene la clave `amount` |
| `P-06` | Payload | Identificador de envío | `submissionId: "abc"` | `payload.submissionId === "abc"` |
| `P-07` | Payload | Contacto heredado campo a campo | adicional con correo propio y sin teléfono; otro con teléfono propio y sin correo | el primero conserva su correo y lleva el teléfono del principal; el segundo conserva su teléfono (normalizado) y lleva el correo del principal |
| `PV-05` | Payload | Consentimiento en el payload | un `ConsentRecord` | `payload.consent` es idéntico y el resto del contrato no cambia (caso definido en SPEC-003 §7.1) |

> Nota: los IDs se renumeraron respecto del anexo anterior, cuyo `V-12` a `V-17` pasó a `V-01` a `V-07`. El antiguo `V-13` (`"11111111k"`) era un RUT inválido: el dígito verificador de 11.111.111 es `1`. Se reemplazó por `"10000013k"`.

---

## 7. Reglas de UI/UX

Las reglas de interacción (auto-focus, dropdown de correo, formato del teléfono al salir del campo y navegación al eliminar participantes) se especifican únicamente en **SPEC-002 §3**.
