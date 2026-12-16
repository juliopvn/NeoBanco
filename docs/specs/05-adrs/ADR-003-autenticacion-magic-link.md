# ADR-003 — Magic link y sesiones

- **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-15 · v0.10 (aprobado)
- **Fecha:** 2026-12-15 · **Versión:** 0.10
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
6. Impersonación (v0.10): la cookie lleva además `imp`, el id del registro de `auditoriaImpersonacion` abierto. El servidor solo la honra mientras ese registro siga abierto (sin `fin`) y pertenezca al admin de la cookie, así que salir —aunque sea desde otra pestaña— la revoca en servidor. Impersonar y salir conservan el `iat` original: nunca alargan la sesión. Mientras `imp` está en la cookie, el proxy rechaza toda petición que no sea de lectura (salvo salir) y cada servicio de escritura repite la comprobación.

## Alternativas consideradas
| Alternativa | Motivo |
|---|---|
| Contraseñas | No pedidas |

## Consecuencias
- ✅ Sin contraseñas que custodiar.
- ⚠️ Depende de la entrega de email (F-06).
- Duración de sesión definida: 7 días (E2).
- ⚠️ Limitación conocida (v0.8): la sesión es una cookie firmada sin estado en servidor, así que el cierre de sesión solo la borra del navegador; una copia robada seguiría válida hasta caducar (7 días). Revocarla exigiría una colección de sesiones, que no está en el alcance (F1–F10).
