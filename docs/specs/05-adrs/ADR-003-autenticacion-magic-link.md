# ADR-003 — Magic link y sesiones

- **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-15 · v0.2 (aprobado)
- **Fecha:** 2026-12-15 · **Versión:** 0.2
- **Decisores:** JCPVN
- **Requisitos:** FR-001–FR-009, NFR-006

## Contexto
I pide magic link; P A.3 exige hash, un solo uso y caducidad.

## Decisión
1. Token aleatorio; se guarda solo su hash con `expiraEn` y `usadoEn`.
2. Canje en una actualización atómica condicional (no usado y no caducado).
3. Sesión en cookie httpOnly, SameSite, firmada con `AUTH_SECRET`; caducidad de 7 días.
4. Protección de rutas con el mecanismo vigente de Next.js 16 (`proxy`; verificar en documentación oficial) y comprobación en cada handler.
5. Rate limit por email: 5 solicitudes / 15 min.

## Alternativas consideradas
| Alternativa | Motivo |
|---|---|
| Contraseñas | No pedidas |

## Consecuencias
- ✅ Sin contraseñas que custodiar.
- ⚠️ Depende de la entrega de email (F-06).
- Duración de sesión definida: 7 días (E2).
