# SPEC-004: Términos y Condiciones

* **Estado:** Borrador para revisión (SDD), v2 (pago solo por transferencia, con los datos de la cuenta, SPEC-005 §2)
* **Capa:** Contenido (`src/content/legal/`) y presentación (React + Tailwind)
* **Dependencias:** `SPEC-003` (visor `LegalDialog`, `LegalDocument`, `ConsentFields`, versionado y evidencia de consentimiento), `SPEC-002` (condiciones de transporte y tarifas), Especificación técnica §3
* **Metodología:** TDD (Vitest + React Testing Library)

> **Aviso:** el texto final debe ser revisado por la persona responsable de la iglesia y, si es posible, por un asesor legal. Este spec fija **qué debe decir y cómo se comporta**.

## 1. Objetivo y Alcance

Publicar los **Términos y Condiciones** de la inscripción al paseo, en la URL pública `/terminos` que Google exige para verificar una aplicación web (SPEC-003 §4.5), y exigir su aceptación explícita antes de enviar el registro. Todo el mecanismo (visor, enlaces, casillas, evidencia y versionado) está definido en SPEC-003 y **no se repite aquí**. Este spec define solo:

1. El **contenido** del documento (§2).
2. Cómo se mantiene **coherente** con lo que la SPA ya muestra y calcula (§3).
3. Las pruebas específicas (§5).

**Fuera de alcance:** términos de uso de un sitio en general (la SPA es solo un formulario de inscripción), pasarela de pago (el pago es por transferencia bancaria aparte) y reglas de conducta durante el paseo, salvo las que la iglesia quiera incluir (§2.9).

## 2. Contenido de los Términos y Condiciones

El documento es un `LegalDocument` (SPEC-003 §4.1) con `id: 'terms'`. Secciones, en este orden:

### 2.1. Objeto y aceptación

Qué es el servicio (inscribir un grupo familiar al paseo de la iglesia), quién lo organiza (`organization.legalName`) y que **enviar la inscripción implica aceptar estos términos**. Remite a la Política de Privacidad para el tratamiento de datos.

### 2.2. Quién puede inscribirse

* La inscripción la realiza una **persona mayor de edad**, que actúa como participante principal.
* Cada inscripción admite **hasta 5 participantes**, incluido el principal.
* El principal declara que los datos entregados son **verdaderos y completos**, y que cuenta con la autorización de las personas inscritas. Respecto de los **menores**, declara ser madre, padre, tutor o cuidador legal.
* El principal es el **único contacto**: recibe toda la comunicación, incluida la entrada digital.

### 2.3. Tarifas y cálculo del monto

Reproduce la tabla de tarifas vigente: 0 a 5 años $0, 6 a 10 años $4.500, 11 años en adelante $9.000. Además:

* El monto lo calcula automáticamente la SPA según la **edad declarada**.
* Si la edad declarada es inexacta y el monto resulta menor al que correspondía, la organización puede **solicitar la diferencia** o negar el ingreso hasta regularizarla.
* La edad se considera al momento de la inscripción.

### 2.4. Pago y comprobante

* El pago se hace **solo por transferencia bancaria, fuera de la SPA**, a la cuenta de la organización, y luego se adjunta el comprobante (imagen PNG, JPG o JPEG de hasta 5 MB) en el que se vean el monto, la fecha y la cuenta de destino.
* La sección termina con la lista de **datos de la cuenta** (titular, RUT, banco, tipo de cuenta, número y correo), construida desde `bankAccount` en `organization.ts` (SPEC-005 §2.2), no escrita a mano. Titular, RUT y correo son los de `organization`.
* La inscripción queda **recibida**, **no confirmada**, hasta validar el pago. La SPA no informa el estado de la validación.
* El pago se valida con apoyo de **herramientas automatizadas**, y la organización puede pedir información adicional o rechazar un comprobante ilegible, adulterado o que no corresponda.
* Mientras no se valide el pago, **no se emite la entrada**.

### 2.5. Entrada digital con código QR

* Se envía **al correo del participante principal** una vez validado el pago.
* El QR es **personal e intransferible** respecto del grupo inscrito y se debe presentar el día del paseo.
* El principal es responsable de ingresar un correo correcto y revisar su carpeta de *spam*. La organización no responde por correos mal escritos.

### 2.6. Transporte

Reproduce las condiciones de SPEC-002 §2.1 y de la Especificación técnica §3.2:

1. El bus de acercamiento tiene un límite de 65 personas (SPEC-006).
2. Salida única desde la iglesia, sin paradas intermedias hasta el recinto.
3. El regreso no tiene paradas intermedias; la única parada es la iglesia.
4. El horario de salida se comunica en los servicios de la iglesia y/o el mismo día o el día anterior.
5. Si no quedan asientos en el bus, los menores de 6 años viajan en el asiento de su apoderado.

Además: **los cupos de transporte son limitados** (el bus tiene un límite de 65 personas), los anuncia la tesorería en la iglesia (con el correo de contacto para más información) y pedir transporte **no garantiza** un cupo.

### 2.7. Cambios, cancelaciones y devoluciones

**Contenido a definir por la iglesia** (§6). El documento debe, como mínimo, indicar:

* si se pueden **modificar** datos de los participantes tras inscribir y cómo (por el correo de contacto),
* si hay **devolución** del monto, y en qué casos y plazo,
* qué ocurre si la organización **suspende o reprograma** el paseo (por ejemplo, devolución total o traslado a la nueva fecha).

**Decisión de la iglesia:** todo cambio, cancelación o devolución se gestiona **contactando a la tesorería** (correo de `organization.ts`). El texto no promete devoluciones automáticas. `TC-03` impide publicar con placeholders.

### 2.8. Responsabilidad de los asistentes

* Cada **adulto** responde por su comportamiento y el de los menores a su cargo. Los menores deben ir **acompañados** por un adulto responsable durante el paseo, según defina la iglesia.
* La organización **no responde** por objetos personales perdidos y se reserva el derecho de admisión por conductas que pongan en riesgo a otras personas.
* Las limitaciones de responsabilidad no pueden excluir las que la ley no permite limitar. El texto final debe revisarlo un asesor legal.

### 2.9. Imágenes y fotografías

La iglesia **sí toma fotografías y videos** del paseo. La sección indica la finalidad (difundir las actividades de la iglesia), que la autorización alcanza a quien se inscribe y a las personas que inscribe, y cómo pedir que se retire una imagen (escribiendo al correo de contacto). La autorización es una **casilla propia**, distinta de la aceptación de los términos (SPEC-003 §6), y queda registrada en `consent.imagesAuthorized`.

### 2.10. Propiedad intelectual y uso de la SPA

Breve: el contenido y la identidad visual de la SPA pertenecen a la organización, y no se debe usar la SPA para fines distintos a la inscripción ni intentar alterar su funcionamiento ni el del webhook.

### 2.11. Modificaciones, ley aplicable y contacto

* La organización puede modificar los términos. Las inscripciones ya realizadas se rigen por **la versión que aceptaron** (la evidencia de SPEC-003 §5.1 guarda cuál fue).
* Ley chilena y tribunales competentes del domicilio indicado en `organization.address`.
* Correo para consultas: `organization.privacyEmail` (o un campo `contactEmail` si la iglesia prefiere separar los canales).

## 3. Coherencia con el resto de la SPA

El riesgo principal de este documento es que **diga algo distinto de lo que la SPA hace**. Para evitarlo:

1. **Las tarifas del documento salen de `fares.ts`**, no se escriben a mano. `termsAndConditions.ts` construye el texto de §2.3 con las constantes y `formatCLP`, así que si se cambia una tarifa, cambia el documento y la tabla de `EventInfoBanner`.
2. **Los datos de la cuenta** salen de `bankAccount` (`organization.ts`), la misma fuente que usa la pantalla de pago (SPEC-005 §2.3).
3. **El máximo de participantes** (5) y **el tamaño máximo del voucher** (5 MB) se importan de las constantes del dominio (`participant`, `voucher`), no se repiten.
4. **Las condiciones de transporte** de §2.6 se importan de una única fuente compartida con `EventInfoBanner`. Si hoy están dentro del componente, se extraen a `src/content/transportRules.ts` y ambos las consumen.
5. Cualquier cambio en esas reglas **sube la versión** del documento (§4).

## 4. Versionado

* `termsAndConditions.version` sale de `TERMS_VERSION` (`organization.ts`), separada de `PRIVACY_VERSION` de la Política de Privacidad: así un cambio en los Términos no obliga a cambiar la versión de la Política.
* Es una fecha `AAAA-MM-DD` y se cambia **en el mismo commit** que cualquier cambio sustantivo de contenido (no en correcciones tipográficas).
* El test `TC-07` guarda una **huella del contenido** (hash del documento serializado) junto a la versión, de modo que un cambio de contenido sin cambio de versión hace fallar la suite. Al subir la versión, se actualiza la huella en el mismo commit.
* La versión vigente es la que viaja en `consent.termsVersion` (SPEC-003 §5.1).

## 5. Matriz de Casos de Prueba (TDD)

IDs con prefijo `TC-` (términos y condiciones). El mecanismo común (visor, casillas, errores, evidencia) ya tiene cobertura en `PV-08` a `PV-20`.

| ID | Unidad | Escenario | Resultado esperado |
| --- | --- | --- | --- |
| `TC-01` | `termsAndConditions` | Estructura del documento | Tiene `id: 'terms'`, versión no vacía, las secciones de §2 en orden y `id` de sección únicos |
| `TC-02` | `termsAndConditions` | Tarifas | El texto contiene `$0`, `$4.500` y `$9.000`, formados desde `fares.ts` |
| `TC-03` | `termsAndConditions` | Sección de cambios y devoluciones con texto placeholder | El test falla, así que no se puede publicar sin definir la política (§2.7) |
| `TC-04` | `termsAndConditions` | Límites | El texto menciona "5 participantes" y "5 MB", tomados de las constantes del dominio |
| `TC-05` | `termsAndConditions` / `EventInfoBanner` | Reglas de transporte | Las 5 reglas del documento son **idénticas** a las del banner (misma fuente) |
| `TC-06` | `termsAndConditions` | Ninguna sección vacía | Toda sección tiene al menos un párrafo o un ítem |
| `TC-07` | `termsAndConditions` | Cambio de contenido sin cambio de versión | La huella no coincide con la versión y el test falla |
| `TC-08` | `LegalPage` | Ruta `/terminos` | Muestra el documento completo con título, versión e índice de secciones (cubre la URL pública de SPEC-003 §4.5) |
| `TC-09` | `ConsentFields` | Clic en el enlace de la casilla de términos | Abre el documento de términos, no el de privacidad |
| `TC-10` | `PaymentStep` | Envío con las tres casillas marcadas | El `POST` incluye `consent.termsVersion` igual a `termsAndConditions.version` e `imagesAuthorized: true` |
| `TC-11` | `LegalDialog` | Cerrar el diálogo de términos con la casilla aún sin marcar | La casilla **no** se marca sola: leer el documento no equivale a aceptarlo |
| `TC-12` | `termsAndConditions` | Cupos de transporte | La sección de transporte dice que los cupos son limitados, que los anuncia la tesorería, e incluye el correo de contacto |
| `TC-13` | `termsAndConditions` | Mayoría de edad y menores | El texto exige que el principal sea mayor de edad y que los menores no asistan solos |
| `TC-14` | `termsAndConditions` | Datos de pago | La sección `pago` habla de transferencia (no de depósito) y lista titular, RUT, banco, tipo, número de cuenta y correo tomados de `bankAccount` |
| `TC-15` | `termsAndConditions` | Cupo del bus | La sección `transporte` dice "límite de 65 personas" (desde `BUS_CAPACITY`) y la regla de los menores de 6 años (SPEC-006) |

## 6. Decisiones abiertas (las define la iglesia)

1. **Resuelta** (§2.7): contactar a la tesorería.
2. **Resuelta** (§2.6): los cupos de transporte son **limitados** y los anuncia la tesorería en la iglesia; pedir transporte no garantiza cupo. Desde SPEC-006 se publica el límite del bus: 65 personas.
3. **Resuelta** (§2.8): los menores no pueden asistir solos y el participante principal es siempre mayor de edad. Se valida en el dominio (SPEC-001 §3.7, `V-25`).
4. **Resuelta** (§2.9): sí se toman fotos y videos, con una **tercera casilla propia** en el paso de pago, obligatoria por decisión de la iglesia (ver nota legal abajo).
5. **Resuelta:** datos del responsable en `organization.ts`.

> **Nota legal:** una autorización obligatoria para poder inscribirse puede no considerarse "libre" según la Ley 21.719. Alternativa: hacer la casilla de fotos **opcional** y registrar la respuesta. Conviene validarlo con un asesor.
6. **Fecha de efecto**: `version` y `effectiveDate` deben ser la fecha real de publicación (la nueva ley de datos ya rige desde el 1 de diciembre de 2026).

## 7. Criterios de Aceptación (Definition of Done)

1. Los tests de SPEC-001, SPEC-002, SPEC-003 y `TC-01` a `TC-15` pasan en verde.
2. Tarifas, límites y condiciones de transporte salen de **una sola fuente**: no hay copias que puedan divergir.
3. Las decisiones de §6 están resueltas y no queda ningún placeholder en el texto publicado.
4. La iglesia aprobó el contenido, y `version` y la huella de `TC-07` están al día.
5. Estilos y accesibilidad según SPEC-003 §8 (solo Tailwind, mobile-first, uso con teclado).

## 8. Cambios a otros specs al aprobar este

| Spec / archivo | Cambio |
| --- | --- |
| SPEC-002 §2.1 | Aclarar que las condiciones de transporte viven en `src/content/transportRules.ts` y las consumen `EventInfoBanner` y los Términos |
| SPEC-002 §5 | Referenciar `TC-*` |
| `CLAUDE.md` | Agregar `src/content/` a la descripción de capas |
