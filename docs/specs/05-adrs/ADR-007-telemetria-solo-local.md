# ADR-007 — Telemetría solo en local

- **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-17 · v0.3 (aprobado)
- **Fecha:** 2026-12-17 · **Versión:** 0.3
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
- ⚠️ En staging y producción solo hay logs de runtime de Vercel: retención corta en el plan gratuito (duración no verificada), sin trazas distribuidas y sin paneles ni búsqueda por `operacionId` entre peticiones.
- ⚠️ No hay alertas automáticas: los fallos de webhook y los errores 5xx se detectan con el smoke del pipeline y revisando a mano los logs de Vercel (spec 03.4 §4).
- ⚠️ Diagnosticar fallos que solo ocurren en el entorno real es más lento; por eso los logs JSON con `operacionId` se escriben siempre a stdout, aunque OTEL esté apagado (NFR-011).
- ✅ Verificado en B.4 y B.5: la configuración rechaza `OTEL_ENABLED=true` fuera de local y staging y producción arrancan. ⏳ Los logs en el panel de Vercel no se han inspeccionado.
