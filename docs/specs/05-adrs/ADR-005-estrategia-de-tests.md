# ADR-005 — Estrategia de tests

- **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-14 · v0.1 (aprobado)
- **Fecha:** 2026-12-14 · **Versión:** 0.1
- **Decisores:** JCPVN
- **Requisitos:** NFR-013, NFR-016, NFR-018, KPI-03

## Contexto
R exige tests que prueben lo que puede romperse.

## Decisión
1. Vitest: unit (dominio puro) e integración (Mongo rs0 real).
2. Playwright e2e con servicios de docker compose; magic link por API de Mailpit.
3. Cada invariante se rompe a propósito una vez para comprobar que un test falla.
4. Los tests crean saldos solo con servicios de dominio.

## Alternativas consideradas
| Alternativa | Motivo |
|---|---|
| Mongo en memoria sin rs | No soporta transacciones reales |

## Consecuencias
- ✅ Pruebas realistas.
- ⚠️ CI más lento.
