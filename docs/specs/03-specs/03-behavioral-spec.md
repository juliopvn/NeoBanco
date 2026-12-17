# 03.3 — Especificación comportamental

> **Versión:** 0.6 · **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-15 · v0.6 (aprobado)

## 1. Máquinas de estado
```mermaid
stateDiagram-v2
  [*] --> solicitado
  solicitado --> aprobado: admin aprueba
  solicitado --> rechazado: admin rechaza (motivo)
  aprobado --> aceptado: usuario acepta (abono)
  aprobado --> expirado: edad ≥ 7 días
  rechazado --> [*]
  aceptado --> [*]
  expirado --> [*]
```
| Transición | Guarda | Efecto | FR |
|---|---|---|---|
| solicitado→aprobado | actor admin ∧ actor ≠ solicitante | validadoPor, fecha | FR-071, 076 |
| solicitado→rechazado | admin ∧ motivo no vacío | motivoRechazo | FR-071 |
| aprobado→aceptado | actor = solicitante ∧ cuenta destino abierta | postOperation abono | FR-072–075 |
| aprobado→expirado | edad desde aprobación ≥ 7 días (UTC), evaluada al consultar o aceptar | estado=expirado | FR-077 |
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
| F-07 | S3/R2 caído | error de subida | la operación de dinero no se revierte; sin `justificanteKey`; el justificante se regenera al solicitarlo | derivado, E2 | degradación |
| F-08 | Mongo transitorio (tx) | TransientTransactionError | reintento acotado | derivado | retry |
| F-09 | Doble envío con la misma clave | índice único | resultado original | R | idempotency |
| F-10 | Pago recibido que no se puede abonar (cuenta cerrada tras iniciar el depósito, importe o moneda distintos al pedido) (v0.6) | comprobación en el webhook | el depósito pasa a `fallido`, no se abona, se registra en el log y responde 200; sin reembolso automático (fuera de alcance) | derivado, Stripe | idempotency |
| F-11 | Proceso caído entre el abono y la marca `completado` (v0.6) | el depósito sigue `pendiente` | el reintento de Stripe repite el abono sin efecto (clave `stripe-deposito:<id>`) y cierra la marca | derivado | idempotency |

## 3. Reglas temporales
| Regla | Valor | Zona | FR |
|---|---|---|---|
| TTL magic link | 15 min (env) | UTC | FR-003 |
| Límite diario débito | `limiteCents` de la tarjeta por día | UTC | FR-044 |
| Expiración préstamo | 7 días desde la aprobación | UTC | FR-077 |
| Caducidad de sesión | 7 días | UTC | FR-005 |

## 4. SLO
| ID | SLI | SLO | Fuente |
|---|---|---|---|
| SLO-01 | Disponibilidad de `/api/health` | 99 % (E2/P-05) | — |
| SLO-02 | p95 de operaciones de dinero | ≤ 500 ms (E2/P-05) | NFR-014 |
Error budget y política de consumo: no definidos (E2: uso de demo). En desplegados no hay alertas automáticas (P B.6).
