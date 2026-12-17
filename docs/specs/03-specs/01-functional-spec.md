# 03.1 — Especificación funcional

> **Versión:** 0.16 · **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-16 · v0.16 (aprobado)

## 1. Convenciones
- Superficie: route handlers `/api/**` (JSON UTF-8) y server actions de Next.js 16 que delegan en los mismos servicios. Los contratos están en `../04-contracts.ts`.
- Importes: enteros en céntimos (`amountCents`), moneda EUR. Fechas ISO-8601 UTC.
- Auth: cookie de sesión httpOnly. Roles `usuario` y `admin`. Cada handler comprueba sesión, rol y propiedad del recurso.
- **`x-request-id` (v0.12):** cada respuesta lleva un `x-request-id`. Si el cliente envía uno con forma de UUID se conserva; cualquier otro valor se sustituye por uno generado (así un cliente no puede falsificar ni inyectar texto en los logs).
- **Idempotencia:** `Idempotency-Key` obligatoria en: transferencia, retirada, compra de tarjeta, liquidación de crédito, pago de tributo, cargo de mandato, aceptar préstamo. Depósito: idempotente por `event.id` de Stripe.
- Errores: JSON `{code, message}`, estilo RFC 9457 simplificado [SUPUESTO].
- Paginación: `?page=&size=` (size por defecto 10; máximo 100 [SUPUESTO], v0.5; fuera de rango = `VALIDATION_ERROR`).
- Datos sensibles: nunca en respuestas completas ni logs (tarjeta enmascarada, sin DNI en logs).

### Catálogo de errores
| code | HTTP | Significado |
|---|---|---|
| UNAUTHENTICATED | 401 | Sin sesión |
| FORBIDDEN | 403 | Rol o propiedad insuficiente |
| NOT_FOUND | 404 | Recurso inexistente o ajeno |
| VALIDATION_ERROR | 400 | Fallo de zod |
| RATE_LIMITED | 429 | Demasiadas solicitudes de magic link |
| TOKEN_INVALID | 400 | Token caducado, usado o inexistente |
| INSUFFICIENT_FUNDS | 422 | Saldo insuficiente |
| ACCOUNT_CLOSED | 422 | Cuenta cerrada |
| SAME_ACCOUNT | 422 | Origen = destino |
| ACCOUNT_NOT_CLOSABLE | 422 | Saldo, tarjetas o mandatos activos |
| CARD_LIMIT_EXCEEDED | 422 | Compra supera el límite |
| MANDATE_CANCELLED | 422 | Mandato no activo |
| INVALID_TRANSITION | 409 | Transición de préstamo inválida |
| IMPERSONATION_READ_ONLY | 403 | Escritura durante impersonación |
| INVALID_SIGNATURE | 400 | Webhook con firma inválida |
| IDEMPOTENCY_CONFLICT | 409 | Misma clave con payload distinto |
| SERVICE_UNAVAILABLE | 503 | Servicio no configurado, p. ej. sin `STRIPE_SECRET_KEY` (v0.6) |

## 2. Endpoints
### Auth
| Método | Ruta | Rol | Descripción | FR |
|---|---|---|---|---|
| POST | /api/auth/magic-link | público | Solicita enlace | FR-001, 006 |
| GET | /api/auth/verify | público | Canjea token y crea sesión; redirige a `/`. Por ser un enlace de navegador, un token inválido, caducado o usado redirige a `/login?error=token_invalid` (v0.4) | FR-002–005 |
| POST | /api/auth/logout | autenticado | Cierra sesión | FR-005 |
### Cuentas y libro
| Método | Ruta | Rol | Descripción | FR |
|---|---|---|---|---|
| POST | /api/cuentas | usuario | Abre cuenta | FR-010 |
| GET | /api/cuentas | usuario | Lista propias | FR-011 |
| GET | /api/cuentas/{id} | usuario | Detalle + movimientos paginados | FR-012 |
| POST | /api/cuentas/{id}/cerrar | usuario | Cierra | FR-013, 014 |
| POST | /api/transferencias | usuario | Cuerpo `{origenId, ibanDestino, importeCents}` y cabecera `Idempotency-Key`. El destino es un IBAN ES válido: si es de una cuenta de NeoBanco la transferencia es interna (cargo + abono con `operacionId`); si no, externa simulada (solo cargo). La respuesta incluye solo el movimiento del origen (v0.5) | FR-020–028 |
| POST | /api/retiradas | usuario | Cuerpo `{cuentaId, importeCents}` y cabecera `Idempotency-Key`; destino simulado, solo cargo (v0.6) | FR-034–036 |
### Depósitos
| Método | Ruta | Rol | Descripción | FR |
|---|---|---|---|---|
| POST | /api/depositos | usuario | Cuerpo `{cuentaId, importeCents}` (mínimo 50 céntimos, el mínimo de Stripe en EUR; v0.8); crea un `depositoStripe` pendiente y una sesión de Checkout (pago único, EUR) y devuelve `{depositoId, checkoutUrl}`; no cambia el saldo (v0.6) Una petición inválida da 400 y una cuenta ajena 404 **antes** de necesitar la clave de Stripe; sin `STRIPE_SECRET_KEY`, solo una petición válida da 503 (v0.12). | FR-030 |
| POST | /api/stripe/webhook | Stripe (firma) | Abona; cuerpo crudo. Abona con `checkout.session.completed` y `checkout.session.async_payment_succeeded` solo si `payment_status` no es `unpaid`; `async_payment_failed` y `checkout.session.expired` (sesión caducada sin pagar) marcan el depósito pendiente como fallido; otros eventos se ignoran con 200 (v0.6, v0.8) | FR-031–033 |
### Tarjetas
| Método | Ruta | Rol | Descripción | FR |
|---|---|---|---|---|
| POST/GET | /api/tarjetas | usuario | Crea / lista | FR-040–042 |
| POST | /api/tarjetas/{id}/compras | usuario | Cuerpo `{concepto, importeCents}` y cabecera `Idempotency-Key`. Débito: carga la cuenta (libro) si cabe en el límite diario y hay saldo. Crédito: acumula sin tocar la cuenta. Una tarjeta cancelada rechaza con `INVALID_TRANSITION` (v0.7) | FR-043–048 |
| GET | /api/tarjetas/{id}/movimientos | usuario | Movimientos | FR-049 |
| POST | /api/tarjetas/{id}/liquidar | usuario | Liquida crédito (acción explícita); cabecera `Idempotency-Key`; solo tarjetas de crédito con dispuesto > 0 (v0.7) | FR-046 |
| POST | /api/tarjetas/{id}/cancelar | usuario | Cancela la tarjeta; un crédito con dispuesto no se cancela (v0.7) | FR-095 |
### Mandatos y tributos
| Método | Ruta | Rol | Descripción | FR |
|---|---|---|---|---|
| POST/GET | /api/mandatos | usuario | Crea (`{cuentaId, referenciaMandato, empresa}`; la fecha es la de alta, la pone el sistema; la referencia es única) / lista con el IBAN de su cuenta (v0.8) | FR-050, 051 |
| POST | /api/mandatos/{id}/cancelar | usuario | Cancela | FR-052 |
| POST | /api/admin/mandatos/{id}/cargos | admin | Emite cargo (`{importeCents}` y cabecera `Idempotency-Key`); movimiento tipo `domiciliacion`. La pantalla del admin llega en A.9 (v0.8) | FR-053–055 |
| GET | /api/tributos | usuario | Catálogo | FR-060 |
| POST/GET | /api/pagos-tributo | usuario | Paga (`{tributoId, cuentaId, referencia, importeCents}` y cabecera `Idempotency-Key`) / lista con el IBAN de la cuenta. Cargo y pago en una transacción; el justificante se genera después (v0.8) | FR-061–063 |
| GET | /api/pagos-tributo/{id}/justificante | usuario | PDF del dueño (`application/pdf`); si no está guardado o no se puede leer, se regenera y se intenta guardar. Otro usuario: 404; el admin: 403 (ruta de usuario) (v0.8) | FR-064, 065 |
### Préstamos
| Método | Ruta | Rol | Descripción | FR |
|---|---|---|---|---|
| POST/GET | /api/prestamos | usuario | Solicita (`{cuentaId, cantidadCents, meses, tipo}`; cantidad ≤ 1.000.000 € y 1–480 meses [SUPUESTO], v0.9) / lista con TIN, cuota y totales informativos | FR-070 |
| GET | /api/prestamos/{id} | usuario | Detalle con TIN y cuadro de amortización informativo (no genera movimientos); evalúa la expiración a los 7 días y la persiste (v0.9) | FR-077, 078 |
| POST | /api/admin/prestamos/{id}/aprobar | admin | Aprueba una solicitud `solicitado`; el aprobador no puede ser el solicitante (v0.9) | FR-071, 074, 076 |
| POST | /api/admin/prestamos/{id}/rechazar | admin | Rechaza con motivo | FR-071 |
| POST | /api/prestamos/{id}/aceptar | usuario | Acepta y abona en una transacción; cabecera `Idempotency-Key` (la misma clave devuelve el resultado original; otra clave sobre un préstamo ya aceptado es `INVALID_TRANSITION`); si lleva 7 días aprobado pasa a `expirado` y se rechaza (v0.9); con la cuenta destino cerrada se rechaza con `ACCOUNT_CLOSED` sin cambiar nada y el préstamo sigue `aprobado` hasta expirar (v0.11) | FR-072–075, 077 |
| POST | /api/prestamos/{id}/documentos | usuario | Adjunta un documento (multipart, campo `archivo`); PDF/PNG/JPEG ≤ 4 MB, hasta 5, solo en `solicitado` [SUPUESTO] (v0.9) | FR-079 |
| GET | /api/prestamos/{id}/documentos/{docId} | usuario o admin | Descarga para el solicitante o el admin; otro usuario: 404 (v0.9) | FR-079 |
### Admin
| Método | Ruta | Rol | Descripción | FR |
|---|---|---|---|---|
| GET | /api/admin/usuarios, /cuentas, /prestamos?estado=solicitado, /mandatos | admin | Listados paginados (`?page=&size=`). Usuarios sin DNI; préstamos por estado (por defecto `solicitado`) con la expiración al día; mandatos activos (ampliación v0.10). La pantalla es `/admin`, con aprobar/rechazar y cargo de mandato; cada tabla pagina de 10 en 10 con su propio parámetro (`?usuarios=2&cuentas=1…`), una página inexistente muestra la última y una inválida, la primera (v0.11) | FR-080, 053, 071 |
| POST | /api/admin/impersonar/{usuarioId} | admin | Inicia una impersonación de solo lectura sobre un `usuario`: registra `inicio`, cierra cualquier registro anterior abierto del admin y marca la cookie (`imp`) sin alargar la sesión. Un no admin recibe 403 sin dejar rastro (v0.10) | FR-081, 084, 086 |
| POST | /api/admin/impersonar/salir | admin (impersonando) | Registra `fin` y devuelve la sesión normal del admin; sin impersonación activa: `INVALID_TRANSITION`. Es la única petición no GET que se admite durante la impersonación (v0.10) | FR-085 |
| GET | /api/health | público | Mongo, correo (SMTP en local; con `EMAIL_PROVIDER=resend`, alcance de `api.resend.com:443`), S3 | FR-094 |

Ejemplo crítico: `POST /api/transferencias` con `Idempotency-Key: k1`
```json
{"fromAccountId":"…","to":{"type":"internal","accountId":"…"},"amountCents":2500,"concept":"Alquiler"}
→ 201 {"operacionId":"op_…","movements":[{"accountId":"…","amountCents":-2500},{"accountId":"…","amountCents":2500}]}
```

## 3. Eventos de dominio (internos, sin bus externo [SUPUESTO])
| Evento | Payload mínimo | Productor | Consumidor |
|---|---|---|---|
| OperacionRegistrada | operacionId, tipo | ledger | log/telemetría |
| DepositoAbonado | paymentId, accountId | stripe webhook | ledger |
| PrestamoAceptado | prestamoId | préstamos | ledger |
| ImpersonacionIniciada/Finalizada | adminId, usuarioId | admin | auditoría |

## 4. Reglas de negocio
| ID | Regla | Dónde | Fuente |
|---|---|---|---|
| BR-01 | cargo permitido ⇔ cuenta abierta ∧ saldoCents ≥ importe | ledger | FR-024, 027 |
| BR-02 | cierre ⇔ saldo = 0 ∧ tarjetas activas = 0 ∧ mandatos activos = 0 | cuentas | FR-013 |
| BR-03 | compra crédito ⇔ dispuesto + importe ≤ límite | tarjetas | FR-047 |
| BR-04 | compra débito ⇔ BR-01 ∧ gastado hoy (UTC) + importe ≤ `limiteCents` de la tarjeta | tarjetas | FR-044 |
| BR-05 | transiciones préstamo: solicitado→aprobado\|rechazado; aprobado→aceptado\|expirado; el resto prohibido | préstamos | FR-074 |
| BR-06 | solo admin aprueba/rechaza; el aprobador ≠ solicitante | préstamos | FR-076 |
| BR-07 | impersonación ⇒ todos los métodos no GET se rechazan | proxy + servicios | FR-083 |
| BR-08 | depósito se abona si firma válida ∧ `paymentId` no procesado | stripe | FR-031, 032 |
| BR-09 | IBAN ES: 24 caracteres, control mod-97 = 1 | cuentas | FR-010 |
| BR-10 | préstamo `aprobado` expira si edad desde la aprobación ≥ 7 días (UTC), evaluado al consultar o aceptar | préstamos | FR-077 |
| BR-11 | cuota francesa = C·i/(1−(1+i)^−n), i = TIN/12, redondeo a céntimos; la última cuota ajusta el residuo; solo informativa | préstamos | FR-078 |
| BR-12 | liquidar crédito = cargo del dispuesto en la cuenta, exige BR-01 y deja dispuesto = 0 | tarjetas | FR-046 |
