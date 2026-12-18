# ADR-006 — GitLab → espejo GitHub → GitHub Actions → Vercel + Atlas + R2 + Resend

- **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-17 · v0.3 (aprobado)
- **Fecha:** 2026-12-17 · **Versión:** 0.3
- **Decisores:** JCPVN
- **Requisitos:** CON-05, CON-07, OPS-001–OPS-005

## Contexto
El GitLab de entrega no se integra con Vercel (P B.3).

## Decisión
1. Espejo manual a GitHub; CI/CD en GitHub Actions.
2. Staging en push a `main`; producción por tag `v*` con aprobación manual.
3. Auto-deploy de Vercel desactivado; despliegue `--prebuilt` desde el pipeline.
4. Atlas M0 con dos bases y un usuario por entorno; acceso `0.0.0.0/0` como riesgo aceptado y documentado.
5. Staging = Preview con alias fijo (confirmado, C-03 resuelto en E2).

## Alternativas consideradas
| Alternativa | Motivo |
|---|---|
| GitLab CI | Descartado por el usuario (P §7) |

## Consecuencias
- ✅ Despliegue solo con tests verdes.
- ⚠️ Espejo manual puede desincronizarse: comprobar con `git ls-remote`.
- ⚠️ El rollback es manual: promover en Vercel el despliegue anterior (RB-01). **No se ha ensayado**: solo existe un despliegue de producción (`v0.1.0`).
- ⚠️ `0.0.0.0/0` en Atlas: mitigado con usuario de mínimo privilegio.
