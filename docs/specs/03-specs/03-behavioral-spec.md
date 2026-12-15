# 03.3 — Especificación comportamental

> **Versión:** 0.1 · **Estado:** Aprobado· **Firma:** JCPVN · 2026-12-14 · v0.1 (aprobado)

## 1. Máquinas de estado
```mermaid
stateDiagram-v2
  [*] --> solicitado
  solicitado --> aprobado: admin aprueba
  solicitado --> rechazado: admin rechaza (motivo)
  aprobado --> aceptado: usuario acepta (abono)
  aprobado --> expirado: ⏳ plazo P-03
  rechazado --> [*]
  aceptado --> [*]
  expirado --> [*]
```
| Transición | Guarda | Efecto | FR |
|---|---|---|---|
| solicitado→aprobado | actor admin ∧ actor ≠ solicitante | validadoPor, fecha | FR-071, 076 |
| solicitado→rechazado | admin ∧ motivo no vacío | motivoRechazo | FR-071 |
| aprobado→aceptado | actor = solicitante ∧ cuenta destino abierta | postOperation abono | FR-072–075 |
| aprobado→expirado | ⏳ | — | FR-077 |
Invariante: un préstamo aceptado tiene exactamente 1 movimiento de abono.

Otras: cuenta `abierta→cerrada` (guarda BR-02, final); tarjeta `activa→cancelada`; mandato `activo→cancelado`; depositoStripe `pendiente→completado|fallido`; token `emitido→usado|caducado`.

## 2. Comportamiento ante fallos
| ID | Escenario | Detección | Comportamiento | Fuente | Patrón (→06) |
|---|---|---|---|---|---|
| F-01 | Falla el abono de una transferencia | excepción en tx | rollback completo | R | transaction |
| F-02 | Dos retiradas simultáneas | update condicional sin match | una se rechaza | R | conditional_update |
| F-03 | Webhook Stripe repetido | `paymentId` ya procesado | 200 sin efecto | R | idempotency |
| F-04 | Cuenta en negativo | guarda BR-01 | rechazo | R | conditional_update |
| F-05 | Firma de webhook inválida | verificación | 400 | P A.5 | signature_verification |
| F-06 | Mailpit/Resend caído | error de envío | error visible; no se crea sesión | derivado | retry/timeout |
| F-07 | S3/R2 caído | error de subida | la operación de dinero no se revierte; justificante pendiente [SUPUESTO ⏳] | derivado | degradación |
| F-08 | Mongo transitorio (tx) | TransientTransactionError | reintento acotado | derivado | retry |
| F-09 | Doble envío con la misma clave | índice único | resultado original | R | idempotency |

## 3. Reglas temporales
| Regla | Valor | Zona | FR |
|---|---|---|---|
| TTL magic link | 15 min (env) | UTC | FR-003 |
| Límite diario débito | ⏳ P-01 | ⏳ | FR-044 |
| Expiración préstamo | ⏳ P-03 | ⏳ | FR-077 |

## 4. SLO
| ID | SLI | SLO | Fuente |
|---|---|---|---|
| SLO-01 | Disponibilidad de `/api/health` | ⏳ Propuesta 99 % (formación) | — |
| SLO-02 | p95 de operaciones de dinero | ⏳ ≤ 500 ms | NFR-014 |
Error budget y política de consumo: ⏳ no aplican hasta fijar SLO-01. En desplegados no hay alertas automáticas (P B.6).
