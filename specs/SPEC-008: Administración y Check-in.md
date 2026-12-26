# SPEC-008: Administración y Check-in

* **Estado:** Implementado (SDD), v1. D-2 resuelto. Pendiente externo: D-1 (bloqueante para producción del menú, §9)
* **Capa:** Infraestructura (`src/infra/supabaseClient.ts`, `src/infra/adminAuth.ts`, `src/infra/adminActions.ts`, `src/infra/checkIn.ts`, Supabase, Make), router (`src/ui/router.ts`) y presentación (`useAdminSession`, `AdminPage`, `AdminLoginPage`, `AdminMenu`, `CheckInPanel`, `RegistrationLookupPage`, `App`)
* **Dependencias:** `SPEC-001` (`validateRut`, `normalizeRut`), `SPEC-005` (patrón de timeout y errores del POST a Make), `SPEC-006` (cliente Supabase y patrón RLS + RPC), `SPEC-007` (página `/inscripcion/{ID_REGISTRO}`, `registration_by_id`, `isRegistrationId`, `groupPaymentStatus`)
* **Metodología:** TDD (Vitest + React Testing Library)

## 1. Objetivo y Alcance

El equipo organizador (2 o 3 personas, todas con los mismos permisos) necesita:

1. **Iniciar sesión** con email y contraseña.
2. Desde un **menú de administración** en `/admin`:
   1. **Validar un voucher manualmente**: aprobar el pago de una inscripción a partir de su `ID_REGISTRO`. Lo ejecuta un escenario de Make que ya existe.
   2. **Reenviar el comprobante de inscripción** a partir de un RUT. Lo ejecuta otro escenario de Make que ya existe.
3. En la página del QR (`/inscripcion/{ID_REGISTRO}`, SPEC-007), **registrar el ingreso (check-in)** de todo el grupo, o deshacerlo, el día del paseo.

Éxito: el día del paseo, el organizador escanea el QR, ve al grupo y marca el ingreso con un toque, sin volver a iniciar sesión. Fuera de ese día, aprueba pagos y reenvía comprobantes sin entrar a Make.

**Principio de seguridad.** Todo `VITE_*` se copia en el bundle público, aunque en Vercel esté cargado como secreto. El login solo decide qué se muestra; la autorización real la hacen siempre el servidor (Supabase para el check-in, Make para validar y reenviar) a partir del token de sesión:

* El check-in solo es posible mediante una función de Postgres que exige que el usuario sea administrador.
* Los escenarios de Make verifican el token antes de actuar (D-1). Mientras eso no exista, el menú **no** debe salir a producción.

**Fuera de alcance:** roles distintos entre administradores, alta de administradores desde la SPA, recuperación de contraseña desde la SPA (se hace desde el dashboard de Supabase), check-in persona por persona, editar otros datos de la inscripción, reenviar el comprobante desde la página del QR (exigiría exponer el RUT completo) y un enlace público a `/admin`.

Los casos de prueba usan una serie propia: `AD-`.

---

## 2. Supabase

### 2.1. Auth

* Proveedor email + contraseña. En *Authentication → Sign In / Providers* se desactiva **"Allow new users to sign up"**: la API no permite crear cuentas.
* También se mantiene desactivado **"Allow anonymous sign-ins"**.
* Las 2 o 3 cuentas se crean a mano en *Authentication → Users* (con *Auto Confirm User*). **Todo usuario de Supabase Auth es administrador**: no hay una tabla aparte. Dar acceso es crear el usuario; quitarlo es borrarlo (o bloquearlo) en el dashboard.
* **Condición de seguridad:** como tener una cuenta equivale a ser admin, la seguridad depende de que los dos ajustes anteriores sigan desactivados. Si se vuelve a activar el registro público, cualquiera podría crearse una cuenta y aprobar pagos o hacer check-in. Si algún día se necesitan cuentas que no sean de admin o roles distintos, solo cambia la definición de `is_admin()` (§2.2); ni la SPA ni Make cambian.
* Duración del access token: la de fábrica (1 hora). La SPA lo renueva sola con el refresh token (§4.1).

### 2.2. SQL

```sql
-- Admin = cualquier usuario autenticado de Supabase Auth que no sea anónimo (§2.1).
create or replace function public.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select (select auth.uid()) is not null
     and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false;
$$;

create or replace function public.check_in_registration(p_id text, p_checked boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.subscribers
     set "CHECK_IN" = p_checked
   where lower(trim("ID_REGISTRO")) = lower(trim(p_id));
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.check_in_registration(text, boolean) from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.check_in_registration(text, boolean) to authenticated;

notify pgrst, 'reload schema';
```

* `is_admin()` no necesita `security definer`: solo lee el JWT de la petición, no ninguna tabla. Es la única definición de "admin": la usan `check_in_registration` y Make (§3.2).

* `subscribers` sigue con RLS y **sin** policies (SPEC-007 §3.1). La única escritura que llega desde la SPA es `check_in_registration`, que solo cambia `"CHECK_IN"` de un `ID_REGISTRO`.
* `check_in_registration` aplica a **todo el grupo**: todas las filas con ese `ID_REGISTRO`. Con `p_checked = false` deshace el ingreso.
* Devuelve el número de filas actualizadas: `0` significa que el registro no existe.
* La comparación del id ignora mayúsculas y espacios, igual que `registration_by_id`.
* Quien no es admin según `is_admin()` (hoy, solo una sesión anónima, que está desactivada) recibe el error `42501` (`forbidden`). `anon` no puede ejecutar ninguna de las dos funciones.
* `"FECHA_ACTUALIZACION"` no se toca: la mantiene Make.

---

## 3. Contrato con Make

### 3.1. Peticiones

| | Validar voucher manualmente | Reenviar comprobante |
| --- | --- | --- |
| Variable con la URL | `VITE_MAKE_APPROVE_URL` | `VITE_MAKE_RESEND_URL` |
| Método | `POST` | `POST` |
| Body | `{ "registration_id": "<ID_REGISTRO>" }` | `{ "rut": "12345678-K" }` |

Headers en las dos:

```
Content-Type: application/json
x-make-apikey: <VITE_MAKE_API_KEY>          (la misma key del registro)
Authorization: Bearer <access_token de Supabase>
```

* `registration_id` se envía tal como lo escribió el admin, sin espacios alrededor, y solo si pasa `isRegistrationId`.
* `rut` se envía con `normalizeRut` (`"12.345.678-k"` → `"12345678-K"`), y solo si pasa `validateRut`. Puede ser el RUT de cualquier persona del grupo: Make resuelve a qué inscripción corresponde.

### 3.2. Validación del token en Make (D-1)

El primer paso de **cada** escenario es un módulo HTTP:

```
POST {SUPABASE_URL}/rest/v1/rpc/is_admin
apikey: <publishable key>
Authorization: Bearer <token recibido en el header Authorization del webhook>
Content-Type: application/json
Body: {}
```

Si la respuesta no es `200` con el cuerpo `true`, el escenario responde `401` y se detiene. Una sola llamada comprueba que el token es válido y no caducó (si no, PostgREST responde `401`) y que el usuario es administrador. Quién es administrador lo define solo `is_admin()` (§2.2).

### 3.3. Respuestas

El módulo *Webhook response* de cada escenario responde:

| Código | Significado | Qué hace la SPA |
| --- | --- | --- |
| `200` | La acción se ejecutó | Resultado `ok` |
| `401` / `403` | Token ausente, inválido, caducado o de alguien que no es admin | Resultado `unauthorized`: cierra la sesión y vuelve al login con *"Tu sesión expiró. Ingresa de nuevo."* |
| `404` | No existe la inscripción (validar) o el RUT (reenviar) | Resultado `not_found` |
| otro, error de red o timeout de 30 s | — | Resultado `error` |

---

## 4. Infraestructura

### 4.1. `src/infra/supabaseClient.ts`

El cliente compartido pasa a guardar la sesión:

```ts
createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } })
```

* La sesión queda en `localStorage` (clave por defecto de supabase-js). El access token se renueva solo mientras la pestaña está abierta; al volver otro día, el refresh token lo renueva.
* Para el público no cambia nada: sin sesión, las peticiones salen como `anon`. Con sesión de admin, `transport_seats_taken` y `registration_by_id` siguen respondiendo igual, porque también están otorgadas a `authenticated` (SPEC-006 §3, SPEC-007 §3.1).
* Sin variables, sigue devolviendo `null`.

### 4.2. `src/infra/adminAuth.ts`

```ts
export type SignInResult = { kind: 'ok' } | { kind: 'invalid_credentials' } | { kind: 'error' }

export async function signIn(email: string, password: string): Promise<SignInResult>
export async function signOut(): Promise<void>
/** Access token vigente (supabase-js lo renueva si caducó); `null` si no hay sesión o falta configuración. */
export async function getAccessToken(): Promise<string | null>
/** Email de la sesión actual, o `null`. */
export async function getSessionEmail(): Promise<string | null>
/** Avisa de login, logout y cambios de usuario (no de `INITIAL_SESSION` ni `TOKEN_REFRESHED`). Devuelve la función para desuscribirse. */
export function onAuthChange(callback: () => void): () => void
/** `true`/`false` según la RPC `is_admin`; `'error'` si no se pudo consultar (ver abajo). */
export async function checkIsAdmin(): Promise<boolean | 'error'>
```

* `signIn` usa `auth.signInWithPassword` con el email recortado (`trim`); la contraseña va tal cual. El código `invalid_credentials` (o estado `400` sin código) → `invalid_credentials`. Cualquier otro código (p. ej. `email_not_confirmed`, una cuenta creada sin *Auto Confirm User*), error, excepción o falta de configuración → `error`. Nunca lanza.
* `signOut` llama a `auth.signOut({ scope: 'local' })` e ignora errores: la sesión local se borra igual.
* `checkIsAdmin` llama a `rpc('is_admin')` con timeout de 5 s. Devuelve `true` o `false` según la respuesta, `false` si la RPC responde `42501` o `401`, y `'error'` ante fallos de red, timeout o falta de configuración (para poder reintentar sin decirle al admin que no tiene permisos).
* `onAuthChange` envuelve `auth.onAuthStateChange` y descarta `INITIAL_SESSION` (el hook ya lee la sesión al montar) y `TOKEN_REFRESHED` (§6.1). Sin cliente, devuelve una función vacía.
* `getAccessToken` y `getSessionEmail` leen `auth.getSession()`; ante un error devuelven `null`.

### 4.3. `src/infra/adminActions.ts`

```ts
export type AdminActionResult =
  | { kind: 'ok' }
  | { kind: 'unauthorized' }
  | { kind: 'not_found' }
  | { kind: 'error' }

export const ADMIN_ACTION_TIMEOUT_MS = 30_000

export async function approveVoucher(registrationId: string): Promise<AdminActionResult>
export async function resendReceipt(rut: string): Promise<AdminActionResult>
```

* Ambas obtienen el token con `getAccessToken()`, hacen el `POST` de §3.1 y mapean la respuesta según §3.3. Nunca lanzan.
* Si falta la URL o `VITE_MAKE_API_KEY` → `error`, **sin** hacer la petición.
* Si no hay token → `unauthorized`, sin hacer la petición.
* `resendReceipt` aplica `normalizeRut` antes de enviar.
* Sin reintento automático: el admin decide si vuelve a pulsar.
* Para los tests, como `submitRegistration`, aceptan un segundo argumento opcional con `url`, `apiKey`, `timeoutMs` y `getToken`.

### 4.4. `src/infra/checkIn.ts`

```ts
export type CheckInResult = { kind: 'ok' } | { kind: 'forbidden' } | { kind: 'not_found' } | { kind: 'error' }

export async function setCheckIn(registrationId: string, checked: boolean): Promise<CheckInResult>
```

* Llama a `rpc('check_in_registration', { p_id, p_checked })` con timeout de 5 s.
* Número mayor que `0` → `ok`. `0` → `not_found`. Error con código `42501`, o respuesta `401` → `forbidden`. Cualquier otro error, excepción, respuesta que no es número o falta de configuración → `error`. Nunca lanza.

### 4.5. Variables de entorno

Nuevas: `VITE_MAKE_APPROVE_URL` y `VITE_MAKE_RESEND_URL`. Se declaran en `src/vite-env.d.ts` y se agregan en Vercel. Las demás no cambian.

---

## 5. Router

* `PATHS.admin` = `/admin`.
* `resolveRoute('/admin')` y `resolveRoute('/admin/')` → `{ name: 'admin' }`. `RouteName` suma `'admin'`.
* `/admin/<algo>` sigue siendo `'unknown'`.

---

## 6. Presentación

### 6.1. `useAdminSession` (`src/components/useAdminSession.ts`)

Hook en un módulo que no es de componente (regla `react-refresh`).

```ts
export type AdminSession =
  | { status: 'loading' }
  | { status: 'signed_out'; expired: boolean }
  /** Hoy no se alcanza (toda cuenta es admin, §2.1); queda por si `is_admin()` cambia. */
  | { status: 'not_admin'; email: string }
  | { status: 'admin'; email: string }
  | { status: 'error' }

export function useAdminSession(): {
  session: AdminSession
  retry: () => void
  /** `expired: true` cuando la sesión se cierra por un `unauthorized` (§6.4). */
  signOut: (options?: { expired?: boolean }) => Promise<void>
}
```

* Al montar, y cada vez que `onAuthChange` avisa de un login o logout, lee el email de la sesión. Sin sesión → `signed_out`. Con sesión, llama a `checkIsAdmin()`: `true` → `admin`, `false` → `not_admin`, `'error'` → `error`.
* Una renovación de token (`TOKEN_REFRESHED`) no vuelve a consultar `is_admin`.
* `loading` solo se muestra al montar y en `retry`. Ante un aviso de `onAuthChange` se mantiene el estado actual hasta tener el nuevo (sin parpadeo en la página del QR). Solo la consulta más reciente actualiza el estado: una respuesta vieja se descarta.
* El aviso `SIGNED_OUT` que emite supabase-js tras `signOut({ expired: true })` no borra `expired`.
* Si falta la configuración de Supabase → `signed_out` (el login mostrará el error al intentar ingresar).
* `signOut(options)` llama a `adminAuth.signOut()` y deja el estado en `signed_out` con `expired` igual a `options.expired ?? false`. Un login posterior lo borra.
* `AdminPage` y `RegistrationLookupPage` usan el hook cada una por su cuenta. No hay contexto compartido: las dos se enteran de los cambios por `onAuthChange`.

### 6.2. `AdminPage` (ruta `/admin`)

| Estado | Qué se ve |
| --- | --- |
| `loading` | Spinner con `role="status"` *"Cargando…"* |
| `signed_out` | `AdminLoginPage` |
| `not_admin` | *"Esta cuenta ({email}) no tiene permisos de administración."* y botón **"Cerrar sesión"** |
| `error` | `role="alert"` *"No pudimos verificar tu sesión."* y botón **"Reintentar"** |
| `admin` | `AdminMenu` |

La página usa el logo y el título `h1` *"Administración"*, como las demás páginas. No hay enlace a `/admin` en el sitio público.

### 6.3. `AdminLoginPage`

* Campos **Email** (`type="email"`, `autocomplete="username"`) y **Contraseña** (`type="password"`, `autocomplete="current-password"`), y botón **"Ingresar"**.
* Auto-focus en Email al montar.
* Validación local: los dos campos son obligatorios (*"Ingresa tu email"*, *"Ingresa tu contraseña"*). No se valida el formato del email: lo decide Supabase.
* Mientras espera, el botón queda deshabilitado con *"Ingresando…"*.
* `invalid_credentials` → `role="alert"` *"Email o contraseña incorrectos."*. `error` → *"No pudimos conectar. Intenta de nuevo."*. Tras un error se vacía la contraseña y se enfoca ese campo.
* `ok` → el hook pasa a `admin` o `not_admin` por `onAuthChange`; la página no navega.
* Si el estado es `signed_out` con `expired: true` (tras un `unauthorized`, §6.4), muestra arriba *"Tu sesión expiró. Ingresa de nuevo."*.

### 6.4. `AdminMenu`

Encabezado con *"Sesión iniciada como {email}"* y el botón **"Cerrar sesión"**. Dos tarjetas, independientes entre sí:

**Validar voucher manualmente**

1. Campo **"ID de registro"** y botón **"Buscar inscripción"**. Si no pasa `isRegistrationId` (tras `trim`) → error de campo *"El ID de registro no es válido"* y no se consulta nada.
2. Se llama a `fetchRegistration` (SPEC-007) con el ID recortado; mientras espera, el botón queda deshabilitado con *"Buscando…"*. `not_found` → *"No encontramos esta inscripción."* (se conserva el ID). `error` → *"No pudimos cargar la inscripción."* con **"Reintentar"**.
3. `found` → resumen para confirmar: *"Grupo de {nombre del principal (o de la primera persona)} · {n} persona(s)"* y el estado del pago (*"Pago en revisión"* / *"Pago confirmado"*, con `groupPaymentStatus`). Si ya está confirmado, aviso *"El pago de este grupo ya figura como confirmado."* (el botón sigue habilitado). Botones **"Aprobar pago"** y **"Cancelar"**.
4. "Cancelar" vuelve al paso 1 conservando el ID, sin llamar a Make.
5. "Aprobar pago" llama a `approveVoucher` (deshabilitado con *"Aprobando…"* mientras espera; una ref `inFlight` impide el doble envío). `ok` → `role="status"` *"Pago aprobado. Make enviará el comprobante al grupo."* y el formulario vuelve al paso 1 vacío. `not_found` → *"Make no encontró esta inscripción."*. `error` → *"No pudimos aprobar el pago. Intenta de nuevo."*. Con estos dos errores se queda en el resumen, para reintentar. "Cancelar" se deshabilita mientras se aprueba.

**Reenviar comprobante**

1. Campo **"RUT"** (acepta puntos, guion y `k` minúscula), con la ayuda *"De cualquier persona del grupo. Ej.: 12.345.678-5"*, y botón **"Reenviar comprobante"**. Si no pasa `validateRut` → *"El RUT no es válido"* y no se envía nada.
2. Llama a `resendReceipt` (deshabilitado con *"Reenviando…"*; ref `inFlight`). `ok` → *"Comprobante reenviado."* y se vacía el campo. `not_found` → *"No encontramos una inscripción con ese RUT."*. `error` → *"No pudimos reenviar el comprobante. Intenta de nuevo."*. Con errores se conserva el RUT.

En las dos tarjetas, un resultado `unauthorized` llama a `signOut({ expired: true })` y el login muestra *"Tu sesión expiró. Ingresa de nuevo."*. Los mensajes de éxito usan `role="status"` y los de error `role="alert"`. El menú no auto-enfoca campos.

### 6.5. Check-in en `RegistrationLookupPage`

* La página usa `useAdminSession()`. Si el estado no es `admin`, se ve exactamente igual que en SPEC-007: no hay panel, enlace ni texto nuevos.
* Con `admin` y en la vista "Encontrada", aparece el componente `CheckInPanel` debajo del badge de pago, con el título **"Check-in del grupo"**:
  * Si **alguna** persona tiene `checkedIn: false` → botón **"Registrar ingreso del grupo"** (llama a `setCheckIn(id, true)`).
  * Si **todas** tienen `checkedIn: true` → texto *"Grupo ingresado"* y botón secundario **"Deshacer ingreso"** (llama a `setCheckIn(id, false)`).
  * Si `groupPaymentStatus` es `pending` → aviso *"El pago aún no está confirmado."*. El botón sigue habilitado: la decisión es del organizador.
* Mientras espera, el botón queda deshabilitado con *"Guardando…"*. Una ref `inFlight` impide el doble toque.
* `ok` → la página vuelve a llamar a `fetchRegistration` y muestra los datos reales (sin estado optimista). Durante esa recarga no se muestra el esqueleto completo: se mantiene la vista y el panel sigue en *"Guardando…"* hasta que llegan los datos. Si la recarga falla, se muestra el estado de error de SPEC-007 con "Reintentar".
* Errores, con `role="alert"` junto al botón: `forbidden` → *"Tu cuenta no tiene permisos para registrar el ingreso."*; `not_found` → *"No encontramos esta inscripción."*; `error` → *"No pudimos guardar el ingreso. Intenta de nuevo."*.

### 6.6. `App.tsx`

* `route.name === 'admin'` → `<AdminPage />`, con `SiteFooter` (enlaces en la misma pestaña).

---

## 7. Privacidad y Términos

No se publica una versión nueva. La Política ya informa la asistencia (check-in) y a Supabase como destinatario (SPEC-007 §6.4), y la validación manual del pago y el reenvío del comprobante son parte de las finalidades ya declaradas. Los administradores no son participantes del paseo.

---

## 8. Integración con Make (resumen de cambios)

En los escenarios "validar voucher manual" y "reenviar comprobante":

1. Leer el header `Authorization` del webhook.
2. Agregar el módulo HTTP de §3.2 como primer paso y cortar con `401` si no responde `true`.
3. Responder `404` cuando no encuentre la inscripción o el RUT, y `200` cuando termine bien (§3.3).
4. Mantener la validación de `x-make-apikey` que ya tienen.

---

## 9. Decisiones abiertas y pendientes externos

| ID | Tema | Responsable | Estado |
| --- | --- | --- | --- |
| D-1 | Validación del token y respuestas `200`/`401`/`404` en los dos escenarios de Make (§3.2, §3.3, §8) | Quien mantiene Make | Pendiente. **Bloquea** la salida a producción de `VITE_MAKE_APPROVE_URL` y `VITE_MAKE_RESEND_URL` |
| D-2 | Ejecutar el SQL de §2.2, desactivar el registro público de usuarios y crear las cuentas confirmadas (*Auto Confirm User*) | Quien administra Supabase | Hecho |

Resuelve la decisión D-2 de SPEC-007 (marcar `CHECK_IN` desde la página).

---

## 10. Matriz de Casos de Prueba (TDD)

### 10.1. Infraestructura

| ID | Unidad | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `AD-01` | `getSupabaseClient` | Con variables | Crea el cliente con `persistSession: true` y `autoRefreshToken: true`; `U-43`, `U-44` y `RL-07` a `RL-09` siguen pasando |
| `AD-02` | `signIn` | Supabase responde con sesión | Llama a `signInWithPassword` con el email recortado y la contraseña; `ok` |
| `AD-03` | `signIn` | Error de credenciales (`invalid_credentials` / `400`) | `invalid_credentials` |
| `AD-04` | `signIn` | Otro error, excepción o falta de configuración | `error`, sin lanzar |
| `AD-05` | `checkIsAdmin` | RPC responde `true`; `false`; error `42501` | `true`; `false`; `false` |
| `AD-06` | `checkIsAdmin` | Error de red, timeout o falta de configuración | `'error'`, sin lanzar |
| `AD-07` | `approveVoucher` | `200` | `POST` a `VITE_MAKE_APPROVE_URL` con body `{ registration_id }` y headers `Content-Type`, `x-make-apikey` y `Authorization: Bearer <token>`; `ok` |
| `AD-08` | `resendReceipt` | `200` con `"12.345.678-k"` | Body `{ "rut": "12345678-K" }` a `VITE_MAKE_RESEND_URL` con los mismos headers; `ok` |
| `AD-09` | `approveVoucher` / `resendReceipt` | `401`, `403`, `404`, `500` | `unauthorized`, `unauthorized`, `not_found`, `error` |
| `AD-10` | `approveVoucher` / `resendReceipt` | Timeout (30 s) o `fetch` rechaza | `error`, sin lanzar |
| `AD-11` | `approveVoucher` / `resendReceipt` | Falta la URL o la API key; no hay token | `error` / `unauthorized`, y `fetch` **no** se llama |
| `AD-12` | `setCheckIn` | RPC devuelve `3`; `0` | Llama a `rpc('check_in_registration', { p_id, p_checked })`; `ok`; `not_found` |
| `AD-13` | `setCheckIn` | Error `42501`; otro error; excepción; respuesta no numérica; falta configuración | `forbidden`; `error` en los demás casos, sin lanzar |

### 10.2. Router

| ID | Unidad | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `AD-14` | `resolveRoute` | `/admin` y `/admin/` | `{ name: 'admin' }`; `/admin/x` → `unknown`; las demás rutas no cambian |

### 10.3. UI

| ID | Componente / flujo | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `AD-15` | `useAdminSession` | Sin sesión; sesión + `true`; sesión + `false`; sesión + `'error'` | `signed_out` (con `expired: false`); `admin`; `not_admin`; `error` (y `retry` vuelve a consultar) |
| `AD-16` | `useAdminSession` | `onAuthChange` avisa de login y luego de logout | Pasa a `admin` y luego a `signed_out`; una renovación de token no vuelve a llamar a `checkIsAdmin` |
| `AD-17` | `AdminLoginPage` | Montar | El foco está en Email |
| `AD-18` | `AdminLoginPage` | Enviar con campos vacíos | Errores *"Ingresa tu email"* / *"Ingresa tu contraseña"* y `signIn` no se llama |
| `AD-19` | `AdminLoginPage` | `invalid_credentials`; `error` | `role="alert"` con el mensaje de §6.3; la contraseña queda vacía y enfocada |
| `AD-20` | `AdminLoginPage` | Doble clic en "Ingresar" | `signIn` se llama una vez; el botón muestra *"Ingresando…"* deshabilitado |
| `AD-21` | `AdminPage` | `loading`, `not_admin`, `error`, `admin` | Spinner; mensaje con el email y "Cerrar sesión"; alerta con "Reintentar"; `AdminMenu` |
| `AD-22` | `AdminMenu` (validar) | ID con formato inválido | *"El ID de registro no es válido"*; ni `fetchRegistration` ni `approveVoucher` se llaman |
| `AD-23` | `AdminMenu` (validar) | ID válido y `found` con pago pendiente | Resumen *"Grupo de {principal} · {n} personas"* y *"Pago en revisión"*; `approveVoucher` aún no se llama |
| `AD-24` | `AdminMenu` (validar) | Resumen con pago confirmado | Aviso *"El pago de este grupo ya figura como confirmado."* |
| `AD-25` | `AdminMenu` (validar) | "Cancelar" en el resumen | Vuelve al paso 1 con el ID; `approveVoucher` no se llama |
| `AD-26` | `AdminMenu` (validar) | "Aprobar pago" → `ok`; `not_found`; `error` | Mensajes de §6.4; con `ok` el formulario queda vacío; doble clic llama una sola vez |
| `AD-27` | `AdminMenu` (validar) | `fetchRegistration` devuelve `not_found`; `error` y luego "Reintentar" | Mensaje de no encontrada; alerta y nueva consulta al reintentar |
| `AD-28` | `AdminMenu` (reenviar) | RUT inválido | *"El RUT no es válido"*; `resendReceipt` no se llama |
| `AD-29` | `AdminMenu` (reenviar) | RUT válido → `ok`; `not_found`; `error` | `resendReceipt` recibe el RUT; mensajes de §6.4; con `ok` el campo queda vacío |
| `AD-30` | `AdminMenu` | Una acción devuelve `unauthorized` | Se llama a `signOut` y el login muestra *"Tu sesión expiró. Ingresa de nuevo."* |
| `AD-31` | `AdminMenu` | "Cerrar sesión" | Se llama a `signOut` y se ve el login |
| `AD-32` | `RegistrationLookupPage` | Sesión `signed_out` o `not_admin` | No aparece *"Check-in del grupo"* ni ningún botón de ingreso; `RL-13` a `RL-18` siguen pasando |
| `AD-33` | `CheckInPanel` | `admin`, alguien sin ingreso, pago confirmado | Botón *"Registrar ingreso del grupo"*; sin aviso de pago |
| `AD-34` | `CheckInPanel` | `admin`, todos con ingreso | *"Grupo ingresado"* y botón *"Deshacer ingreso"* |
| `AD-35` | `CheckInPanel` | `admin` y pago pendiente | Aviso *"El pago aún no está confirmado."* y el botón habilitado |
| `AD-36` | `RegistrationLookupPage` | "Registrar ingreso del grupo" → `ok` | `setCheckIn(id, true)`; *"Guardando…"* deshabilitado; se vuelve a llamar a `fetchRegistration` y las tarjetas muestran *"Ya ingresó"* |
| `AD-37` | `RegistrationLookupPage` | "Deshacer ingreso" → `ok` | `setCheckIn(id, false)` y luego *"Sin ingreso"* en las tarjetas |
| `AD-38` | `RegistrationLookupPage` | `setCheckIn` devuelve `forbidden`; `not_found`; `error` | `role="alert"` con el mensaje de §6.5 y el botón vuelve a habilitarse |
| `AD-39` | `RegistrationLookupPage` | Doble toque en el botón de ingreso | `setCheckIn` se llama una vez |
| `AD-40` | `App` | Navegar a `/admin` | Renderiza `AdminPage` y el pie legal |

---

## 11. Criterios de Aceptación

1. `pnpm test:run`, `pnpm lint` y `pnpm build` en verde.
2. El SQL de §2.2 está aplicado (D-2). Con la key publicable y sin sesión, `rpc('check_in_registration', …)` e `rpc('is_admin')` fallan por permisos; con una sesión válida, `rpc('is_admin')` devuelve `true`.
3. El registro público de usuarios está desactivado: `auth.signUp` con la key publicable falla.
4. Verificación manual con una inscripción de prueba (`RUT` con prefijo `PRUEBA-`):
   * login en `/admin` con una cuenta admin; recargar la página mantiene la sesión;
   * validar voucher muestra el resumen y, al aprobar, Make cambia `ESTADO_PAGO`;
   * reenviar comprobante con el RUT llega al correo;
   * en `/inscripcion/{ID_REGISTRO}` el panel registra y deshace el ingreso, y `"CHECK_IN"` cambia en la tabla;
   * en una ventana privada (sin sesión), la misma página no muestra el panel.
5. D-1 resuelto: un `POST` directo a cada webhook con la API key pero sin `Authorization` (o con un token de una cuenta que no es admin) responde `401` y no ejecuta la acción. Hasta entonces, las variables `VITE_MAKE_APPROVE_URL` y `VITE_MAKE_RESEND_URL` no se configuran en producción.

---

## 12. Cambios a otros specs y archivos

| Spec / archivo | Cambio |
| --- | --- |
| SPEC-002 §2.6 (rutas) | Ruta `/admin` |
| SPEC-006 §4 / SPEC-007 §5.1 | El cliente compartido pasa a `persistSession: true` y `autoRefreshToken: true` (§4.1) |
| SPEC-007 §1 y §8 | El check-in deja de estar fuera de alcance: lo define este spec (D-2 resuelta) |
| `src/vite-env.d.ts` | `VITE_MAKE_APPROVE_URL` y `VITE_MAKE_RESEND_URL` |
| `CLAUDE.md` | SPEC-008 en la lista de specs; nuevas variables; `adminAuth.ts`, `adminActions.ts`, `checkIn.ts`; `useAdminSession`, `AdminPage`, `CheckInPanel`; ruta `/admin`; que el cliente Supabase ahora guarda la sesión |
