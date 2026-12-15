# ADR-002 — Transacciones de Mongo e idempotencia por clave única

- **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-14 · v0.1 (aprobado)
- **Fecha:** 2026-12-14 · **Versión:** 0.1
- **Decisores:** JCPVN
- **Requisitos:** FR-021, FR-026, FR-032, NFR-002, NFR-003

## Contexto
Las operaciones deben ser atómicas e idempotentes; Mongo requiere replica set para transacciones (también en Atlas).

## Decisión
1. `postOperation` es el único punto que escribe movimientos y saldos, dentro de `withTransaction`.
2. Idempotencia: índice único `idempotencyKey`; repetición devuelve el resultado original.
3. Webhook Stripe: único `paymentIntentId` y firma verificada con cuerpo crudo.
4. Reintento solo ante errores transitorios de transacción.

## Alternativas consideradas
| Alternativa | Motivo |
|---|---|
| Sin transacciones (compensaciones manuales) | No garantiza el rollback pedido en R |

## Consecuencias
- ✅ Cargo y abono atómicos.
- ⚠️ Contención en cuentas calientes: aceptable en formación.
- ⏳ Timeouts de transacción por fijar.
