# SPEC-009: Inscripción Eximida de Pago

* **Estado:** Implementado (SDD), v1. Pendiente externo: D-1 (Make, bloqueante para producción, §9)
* **Capa:** Dominio (`src/domain/exemptRegistration.ts`, `src/domain/registrationLookup.ts`), infraestructura (`src/infra/adminActions.ts`, Make) y presentación (`ExemptRegistrationCard` dentro de `AdminMenu`; `Card` y `ResultMessage` pasan a `AdminCard.tsx`)
* **Dependencias:** `SPEC-007` (`groupPaymentStatus`, D-2), `SPEC-001` (`validateParticipant`, `normalizeRut`, `normalizePhone`, `getFullName`), `SPEC-006` (cupo del bus, `fetchSeatsTaken`, `isBusFull`), `SPEC-008` (sesión de admin, contrato y validación del token en Make, patrón de `adminActions`)
* **Metodología:** TDD (Vitest + React Testing Library)

## 1. Objetivo y Alcance

Los organizadores necesitan inscribir a personas que **no pagan** (becados, invitados, servidores) sin pasar por el formulario público, que exige voucher. Desde el menú de `/admin` se agrega una tercera tarjeta, **"Inscribir persona eximida de pago"**, que envía los datos de **una persona** a un escenario de Make. Make la registra igual que una inscripción normal (Google Sheets, Supabase, correo con QR), pero sin pago.

Éxito: un admin inscribe a una persona eximida en menos de un minuto y la persona recibe su QR.

**Fuera de alcance:** inscribir a varias personas en un mismo envío (se hace una por una), editar o anular una inscripción eximida, voucher, tarifa y consentimiento desde la SPA (ver D-2).

Los casos de prueba usan una serie propia: `EX-`.

---

## 2. Formulario

Tarjeta **"Inscribir persona eximida de pago"**, debajo de "Reenviar comprobante". Como las otras tarjetas, no auto-enfoca campos.

| Campo | Control | Reglas |
| --- | --- | --- |
| Nombre | texto | Obligatorio, ≤ 250 caracteres |
| Apellido | texto | Obligatorio, ≤ 250 caracteres |
| RUT | texto | Obligatorio, dígito verificador válido. Al salir del campo se formatea como `12345678-5` |
| Sexo | radio Femenino / Masculino | Obligatorio |
| Edad | número entero | Obligatoria, 0 a 120. **Sin** edad mínima: puede ser un menor |
| Teléfono | `tel` | **Obligatorio**, móvil chileno (`+56 9 XXXX XXXX`; se formatea al salir del campo). Ayuda: *"Si es menor de edad, el del apoderado."* |
| Correo electrónico | `email` con sugerencias de dominio | **Obligatorio**, formato válido. Ayuda: *"Aquí llegará el comprobante con el QR. Si es menor de edad, el del apoderado."* |
| ¿Viajará en el bus de acercamiento? | radio Sí / No | Obligatorio. Con el bus lleno, "Sí" se deshabilita salvo para menores de 6 años (§4) |

Botón **"Inscribir sin pago"**.

* Los errores se muestran en todos los campos al pulsar el botón, con los mismos mensajes que el formulario público (SPEC-001), salvo los de teléfono y email obligatorios: *"Ingresa el teléfono"* e *"Ingresa el correo"*.
* Mientras espera, el botón queda deshabilitado con *"Inscribiendo…"*. Una ref `inFlight` impide el doble envío.

---

## 3. Dominio: `src/domain/exemptRegistration.ts`

```ts
export interface ExemptPayload {
  participants: [{
    nameAndLastName: string
    rut: string           // normalizeRut: "27368480-0"
    age: number
    sex: Sex
    phone: string         // normalizePhone: "+56940399854" (sin espacios)
    email: string         // trim
    needsTransport: boolean
  }]
}

export function validateExemptParticipant(p: Participant, options: { busFull: boolean }): ParticipantErrors
export function buildExemptPayload(p: Participant): ExemptPayload
```

* `validateExemptParticipant` llama a `validateParticipant(p con isPrincipal: false, [], { busFull })`, para que no se exija la edad mínima del principal, y agrega los errores de teléfono y email vacíos.
* `buildExemptPayload` lanza si el participante está incompleto (igual que `buildMakePayload`): hay que validar antes.
* El JSON no lleva `is_contact_principal`, `submissionId`, voucher ni consentimiento: es exactamente la estructura que espera el escenario de Make.

---

## 4. Cupo del bus

* La tarjeta llama a `fetchSeatsTaken()` (SPEC-006) una vez, al montarse.
* `isBusFull(seats)` → "Sí" queda deshabilitado salvo si la edad es ≤ 5, con el mismo aviso que el formulario público. Si el conteo es `null` (error o sin configuración), no se bloquea nada (fail-open, como SPEC-006).
* Make es el responsable final del cupo, como en SPEC-006 D-2.

---

## 5. Contrato con Make

| | Inscribir persona eximida |
| --- | --- |
| Variable con la URL | `VITE_MAKE_EXEMPT_URL` |
| Método | `POST` |
| Body | `ExemptPayload` (§3) |
| Headers | Los mismos de SPEC-008 §3.1: `Content-Type`, `x-make-apikey` y `Authorization: Bearer <access_token>` |

Ejemplo de body:

```json
{
  "participants": [
    {
      "nameAndLastName": "David Miquilena",
      "rut": "27368480-0",
      "age": 9,
      "sex": "masculino",
      "phone": "+56940399854",
      "email": "gregoriomiqui@gmail.com",
      "needsTransport": true
    }
  ]
}
```

Respuestas:

| Código | Significado | Resultado en la SPA |
| --- | --- | --- |
| `200` | Persona inscrita | `ok` |
| `401` / `403` | Token ausente, inválido o caducado | `unauthorized`: cierra la sesión (SPEC-008 §6.4) |
| `409` | Ese RUT ya está inscrito | `duplicate` |
| otro, red o timeout de 120 s | — | `error` |

El timeout es de 120 s, como el registro público, porque Make genera el QR y envía el correo antes de responder.

---

## 6. Infraestructura: `src/infra/adminActions.ts`

```ts
export type ExemptRegistrationResult = AdminActionResult | { kind: 'duplicate' }
export const EXEMPT_TIMEOUT_MS = 120_000

export async function registerExempt(payload: ExemptPayload, options?: AdminActionOptions): Promise<ExemptRegistrationResult>
```

* Reutiliza el `POST` de `approveVoucher` y `resendReceipt`: sin URL o API key → `error`, sin token → `unauthorized`, sin hacer la petición en ninguno de los dos casos. Nunca lanza. Sin reintento automático.
* `404` no se espera en esta acción: se trata como `error`.
* `src/vite-env.d.ts` declara `VITE_MAKE_EXEMPT_URL`.

---

## 7. Resultado en la tarjeta

| Resultado | Mensaje | Formulario |
| --- | --- | --- |
| `ok` | `role="status"` *"{Nombre Apellido} quedó inscrito sin pago. Make enviará el comprobante a {email}."* | Se vacía |
| `duplicate` | `role="alert"` *"Esta persona ya está inscrita (RUT {rut con `formatRut`, p. ej. 12345678-5})."* | Se conserva |
| `error` | `role="alert"` *"No pudimos inscribir a esta persona. Intenta de nuevo."* | Se conserva |
| `unauthorized` | Cierra la sesión: el login muestra *"Tu sesión expiró. Ingresa de nuevo."* | — |

---

## 8. Integración con Make

Escenario nuevo, "inscripción eximida":

1. Validar `x-make-apikey` y el token con `is_admin`, igual que SPEC-008 §3.2. Si falla → `401`.
2. Si el RUT ya está en `subscribers` → `409`.
3. Crear la inscripción con un `ID_REGISTRO` nuevo, `CONTACTO_PRINCIPAL = 'Si'` y el `ESTADO_PAGO` de D-2.
4. Si `needsTransport`, registrar el asiento en `transport`.
5. Generar el QR (`/inscripcion/{ID_REGISTRO}`), enviar el correo y responder `200`.

---

## 9. Decisiones abiertas

| ID | Tema | Responsable | Propuesta |
| --- | --- | --- | --- |
| D-1 | Escenario de Make de §8 con respuestas `200`/`401`/`409` | Quien mantiene Make | Pendiente. **Bloquea** configurar `VITE_MAKE_EXEMPT_URL` en producción |
| D-2 | Qué `ESTADO_PAGO` guarda Make para un eximido | Producto | **Decidido:** Make guarda `EXENTO`, y `groupPaymentStatus` (SPEC-007) lo cuenta como confirmado, igual que `APROBADO` y `APROBADO MANUAL`. Así la página del QR muestra "Pago confirmado" y el check-in no avisa de pago pendiente (`EX-18`) |
| D-3 | Consentimiento | Producto | **Decidido:** el admin inscribe en nombre de la persona y la SPA no registra consentimiento. El admin informa la Política de Privacidad al inscribir (fuera de la SPA). Sin cambios en SPEC-003 |

---

## 10. Matriz de Casos de Prueba (TDD)

| ID | Unidad | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `EX-01` | `validateExemptParticipant` | Persona completa de 9 años | `{}` (sin error de edad mínima) |
| `EX-02` | `validateExemptParticipant` | Teléfono y email vacíos | *"Ingresa el teléfono"* e *"Ingresa el correo"* |
| `EX-03` | `validateExemptParticipant` | RUT, email o teléfono inválidos; nombre vacío | Los mismos mensajes que `validateParticipant` |
| `EX-04` | `validateExemptParticipant` | `busFull` y "Sí" con 9 años; con 4 años | Error de bus lleno; `{}` |
| `EX-05` | `buildExemptPayload` | Persona válida con RUT `27.368.480-0` y teléfono `9 4039 9854` | El JSON de §5 exacto: RUT y teléfono normalizados, sin `is_contact_principal` |
| `EX-06` | `buildExemptPayload` | Persona incompleta | Lanza |
| `EX-07` | `registerExempt` | `200` | `POST` a `VITE_MAKE_EXEMPT_URL` con el body y los tres headers; `ok` |
| `EX-08` | `registerExempt` | `401`, `403`, `409`, `404`, `500` | `unauthorized`, `unauthorized`, `duplicate`, `error`, `error` |
| `EX-09` | `registerExempt` | Timeout de 120 s; `fetch` rechaza | `error`, sin lanzar |
| `EX-10` | `registerExempt` | Sin URL o sin API key; sin token | `error` / `unauthorized`, y `fetch` no se llama |
| `EX-11` | `ExemptRegistrationCard` | Pulsar "Inscribir sin pago" con el formulario vacío | Errores en todos los campos; `registerExempt` no se llama |
| `EX-12` | `ExemptRegistrationCard` | Formulario válido → `ok` | `registerExempt` recibe el payload de §3; mensaje de éxito con nombre y email; el formulario queda vacío |
| `EX-13` | `ExemptRegistrationCard` | `duplicate`; `error` | Alertas de §7; los datos se conservan |
| `EX-14` | `ExemptRegistrationCard` | Doble clic | `registerExempt` se llama una vez; botón *"Inscribiendo…"* deshabilitado |
| `EX-15` | `ExemptRegistrationCard` | Bus lleno (`fetchSeatsTaken` → 65) | "Sí" deshabilitado con edad 9; habilitado con edad 4 |
| `EX-16` | `ExemptRegistrationCard` | `fetchSeatsTaken` → `null` | "Sí" habilitado (fail-open) |
| `EX-17` | `AdminMenu` | `registerExempt` → `unauthorized` | Llama a `onSignOut({ expired: true })` |
| `EX-18` | `groupPaymentStatus` | Todas las personas con `EXENTO` (en cualquier combinación de mayúsculas o espacios); `EXENTO` junto a `APROBADO`; `EXENTO` junto a `PENDIENTE` | `confirmed`; `confirmed`; `pending` |

---

## 11. Criterios de Aceptación

1. `pnpm test:run`, `pnpm lint` y `pnpm build` en verde.
2. Verificación manual con una persona de prueba (`RUT` con prefijo `PRUEBA-` en Make, o un RUT de prueba válido): la tarjeta envía el JSON de §5, Make crea la inscripción y el correo llega con un QR que abre `/inscripcion/{ID_REGISTRO}`.
3. Repetir con el mismo RUT muestra *"Esta persona ya está inscrita"*.
4. D-1 resuelto: un `POST` directo al webhook sin `Authorization` responde `401` y no inscribe.

---

## 12. Cambios a otros specs y archivos

| Spec / archivo | Cambio |
| --- | --- |
| SPEC-008 §6.4 | Tercera tarjeta del menú, definida aquí |
| SPEC-007 §4 | `EXENTO` cuenta como pago confirmado (D-2) |
| `src/vite-env.d.ts` | `VITE_MAKE_EXEMPT_URL` |
| `CLAUDE.md` | SPEC-009 en la lista de specs; `VITE_MAKE_EXEMPT_URL`; `registerExempt`; `exemptRegistration.ts` |
