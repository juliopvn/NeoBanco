# ADR-004 — Una abstracción por servicio externo

- **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-14 · v0.1 (aprobado)
- **Fecha:** 2026-12-14 · **Versión:** 0.1
- **Decisores:** JCPVN
- **Requisitos:** NFR-012, NFR-013, CON-03, CON-04, CON-09

## Contexto
Mailpit→Resend y RustFS→R2 deben ser cambio de configuración.

## Decisión
Interfaces `EmailSender`, `ObjectStorage`, `PaymentProvider`, `Telemetry` con adaptador elegido por variables de entorno validadas con zod; dominio sin imports de infraestructura.

## Alternativas consideradas
| Alternativa | Motivo |
|---|---|
| SDK directo en servicios | Acopla el dominio y dificulta tests |

## Consecuencias
- ✅ Cambios de entorno sin tocar dominio.
- ⚠️ Capa extra: mantener pequeña.
