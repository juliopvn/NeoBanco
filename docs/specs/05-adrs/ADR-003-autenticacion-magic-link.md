# ADR-003 — Magic link y sesiones

- **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-14 · v0.1 (aprobado)
- **Fecha:** 2026-12-14 · **Versión:** 0.1
- **Decisores:** JCPVN
- **Requisitos:** FR-001–FR-009, NFR-006

## Contexto
I pide magic link; P A.3 exige hash, un solo uso y caducidad.

## Decisión
1. Token aleatorio; se guarda solo su hash con `expiraEn` y `usadoEn`.
2. Canje en una actualización atómica condicional (no usado y no caducado).
3. Sesión en cookie httpOnly, SameSite, firmada con `AUTH_SECRET`.
4. Protección de rutas con el mecanismo vigente de Next.js 16 (`proxy`; verificar en documentación oficial) y comprobación en cada handler.
5. Rate limit por email (valor ⏳ P-05).

## Alternativas consideradas
| Alternativa | Motivo |
|---|---|
| Contraseñas | No pedidas |

## Consecuencias
- ✅ Sin contraseñas que custodiar.
- ⚠️ Depende de la entrega de email (F-06).
- ⏳ Duración de sesión sin definir.
