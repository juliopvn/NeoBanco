# ADR-001 — Saldo como proyección con invariante frente al libro

- **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-15 · v0.2 (aprobado)
- **Fecha:** 2026-12-15 · **Versión:** 0.2
- **Decisores:** JCPVN
- **Requisitos:** FR-020, FR-027, FR-028, NFR-004

## Contexto
R exige que el saldo sea exactamente la suma de movimientos; E1/Q1–Q3 eligió proyección.

## Decisión
1. `cuenta.saldoCents` se guarda y se actualiza en la misma transacción que el movimiento.
2. Los cargos usan actualización condicional `saldoCents >= importe`.
3. Los movimientos son append-only, con importe con signo.
4. Un test comprueba `saldoCents == Σ importeCents` tras secuencias aleatorias y concurrentes.
5. Sin descubierto.

## Alternativas consideradas
| Alternativa | Motivo |
|---|---|
| Saldo siempre calculado | Más lento y sin punto natural de bloqueo concurrente |

## Consecuencias
- ✅ Lectura rápida y sin negativos por concurrencia.
- ⚠️ Riesgo de divergencia: mitigado por transacción y test de invariante.
- No hay proceso de reconciliación operativa; la verificación es el test de invariante (alcance de formación).
