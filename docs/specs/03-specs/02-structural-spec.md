# 03.2 — Especificación estructural

> **Versión:** 0.10 · **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-15 · v0.10 (aprobado)

## 1. C4 — Contexto
```mermaid
flowchart LR
  U[Usuario] --> N[NeoBanco web]
  A[Admin] --> N
  N --> M[(MongoDB)]
  N --> E[Email: Mailpit / Resend]
  N --> S[Objetos: RustFS / R2]
  N --> P[Stripe test]
  N -.local.-> O[OpenObserve]
```
## 2. Contenedores
| Contenedor | Tecnología | Responsabilidad |
|---|---|---|
| Web+API | Next.js 16 (Vercel) | UI, route handlers, server actions, `proxy` de rutas |
| Dominio | TypeScript puro | Reglas de dinero, estados, validaciones |
| Infraestructura | Driver mongodb, adaptadores | Repositorios, `EmailSender`, `ObjectStorage`, `PaymentProvider`, `Telemetry` |
| BD | MongoDB replica set | Datos y transacciones |

### 2.1 Módulos
| Módulo | Agregados | Dependencias externas | FR |
|---|---|---|---|
| auth | usuario, magicLinkToken, sesión | EmailSender | FR-001–009 |
| cuentas | cuenta | — | FR-010–014 |
| ledger | movimiento | — | FR-020–028 |
| depositos | depositoStripe | PaymentProvider | FR-030–036 |
| tarjetas | tarjeta, tarjetaMovimiento | — | FR-040–049 |
| mandatos | domiciliacion | — | FR-050–055 |
| tributos | tributo, pagoTributo | ObjectStorage | FR-060–065 |
| prestamos | solicitudPrestamo | ObjectStorage | FR-070–079 |
| admin | auditoriaImpersonacion | — | FR-080–086 |
Regla de dependencia: todo módulo que mueve dinero depende de `ledger`; `ledger` no depende de ninguno; el dominio no depende de infraestructura.

## 3. Despliegue
| Elemento | Local | Staging/Prod | Fuente |
|---|---|---|---|
| App | `npm run dev` | Vercel (Preview alias / Production) | P §2 |
| Mongo | Docker rs0 | Atlas M0, bases `neobanco_staging` / `neobanco_prod` | P §7 |
| Email | Mailpit | Resend | P §2 |
| Objetos | RustFS | R2 (`neobanco-staging`, `neobanco-prod`) | P B |
| Telemetría | OpenObserve | desactivada | CON-06 |

## 4. Modelo de datos
```mermaid
erDiagram
  usuario ||--o{ cuenta : tiene
  cuenta ||--o{ movimiento : registra
  cuenta ||--o{ tarjeta : asocia
  tarjeta ||--o{ tarjetaMovimiento : registra
  cuenta ||--o{ domiciliacion : asocia
  cuenta ||--o{ pagoTributo : paga
  tributo ||--o{ pagoTributo : catalogo
  usuario ||--o{ solicitudPrestamo : solicita
  cuenta ||--o{ depositoStripe : recibe
```
| Colección | Columnas clave | Restricciones |
|---|---|---|
| usuario | dni, nombre, email, role | únicos: email, dni (índice parcial: solo si hay DNI). DNI obligatorio para `usuario` y opcional para `admin` (v0.4). Sin `estado` (v0.3): ningún FR define bloqueo, suspensión ni baja de usuarios; si se necesitara, se abre como FR nuevo. |
| cuenta | usuario_id, iban, saldoCents, estado, version | único iban; `saldoCents >= 0` ($jsonSchema) |
| movimiento | cuenta_id, importeCents (con signo), tipo, operacionId, idempotencyKey, saldoPosteriorCents | único (idempotencyKey, cuenta_id); inmutable (append-only) |
| tarjeta | cuenta_id, tipo, last4, limiteCents, estado, version | limiteCents entero > 0. `version` (v0.7): contador de concurrencia que serializa compras, liquidación y cancelación. Solo se guardan los 4 últimos dígitos |
| tarjetaMovimiento | tarjeta_id, idempotencyKey, importeCents, concepto, fecha, movimiento_id? | único (tarjeta_id, idempotencyKey) (v0.7). `movimiento_id` ausente = compra de crédito sin liquidar; el dispuesto es la suma de esas compras |
| domiciliacion | cuenta_id, referenciaMandato, empresa, fecha, estado, version | único referenciaMandato. `fecha` = alta (sistema). `version` (v0.8): contador de concurrencia que serializa cargo y cancelación |
| tributo / pagoTributo | emisora, ayto / tributo_id, cuenta_id, referencia, importeCents, movimiento_id, justificanteKey | `justificanteKey` solo si la subida a S3 tuvo éxito; clave `justificantes/<pagoId>.pdf`. El catálogo `tributo` lo carga el seed (A.10), sin alta por la app (v0.8) |
| solicitudPrestamo | usuario_id, cuenta_id, cantidadCents, meses, tipo, estado, validadoPor, motivoRechazo, fechas, documentos[] | estado enum. `documentos[]` (v0.9): `{id, key, nombre, contentType, sizeBytes}`; la clave en S3 es `prestamos/<solicitudId>/<docId>`, nunca el nombre del usuario; la expiración se persiste al consultar o aceptar |
| depositoStripe | paymentIntentId/sessionId, cuenta_id, estado, movimiento_id | único paymentIntentId |
| magicLinkToken | tokenHash, usuario_id, expiraEn, usadoEn | único tokenHash; TTL index |
| auditoriaImpersonacion | admin_id, usuario_id, inicio, fin, acciones | `fin` ausente = impersonación abierta. `acciones[]` se crea vacío (v0.10): no se registran lecturas una a una, no hay FR que lo pida |
Todas: `_id`, `createdAt/By`, `updatedAt/By`.

### 4.1 Consulta crítica (invariante)
```js
db.movimiento.aggregate([{ $group: { _id: "$cuenta_id", suma: { $sum: "$importeCents" } } }])
// por cuenta: suma == cuenta.saldoCents. Índice: { cuenta_id: 1, createdAt: -1 }
```
## 5. Decisiones
| Tema | Decisión | ADR |
|---|---|---|
| Saldo | Proyección + invariante | ADR-001 |
| Transacciones | Mongo tx + idempotencyKey única | ADR-002 |
| Auth | Magic link hasheado + sesión | ADR-003 |
| Servicios externos | Abstracciones por env | ADR-004 |
| Tests | Pirámide, romper a propósito | ADR-005 |
| Despliegue | GitLab→GitHub→Vercel | ADR-006 |
| Telemetría | Solo local | ADR-007 |
