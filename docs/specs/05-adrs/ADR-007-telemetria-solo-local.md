# ADR-007 — Telemetría solo en local

- **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-15 · v0.2 (aprobado)
- **Fecha:** 2026-12-15 · **Versión:** 0.2
- **Decisores:** JCPVN
- **Requisitos:** NFR-010, NFR-011, CON-06, C-02 (resuelto, E2)

## Contexto
E1/P §7.4: OpenObserve únicamente en local.

## Decisión
`OTEL_ENABLED=false` en staging y producción; el adaptador existe y activarlo es solo configuración; logs JSON con `operacionId` siempre a stdout.

## Alternativas consideradas
| Alternativa | Motivo |
|---|---|
| OTel en desplegados | Rechazada por el usuario |

## Consecuencias
- ✅ Menos coste y servicios.
- ⚠️ Sin trazas, paneles ni alertas fuera de local; diagnóstico más lento. Debe constar en el README (B.6).
- ⚠️ El requisito de IDEAS se cumple y demuestra solo en local.
