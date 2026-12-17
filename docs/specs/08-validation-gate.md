# 08 — Gate de validación

> **Versión:** 0.13 · **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-16 · v0.13 (aprobado)
> La IA propone el estado; **la aprobación es solo humana**.

## 1–4. Comprobaciones
| # | Criterio | Estado | Evidencia |
|---|---|---|---|
| R1 | Requisitos con fuente | ✅ | 75 FR, 18 NFR, 2 REG, 6 OPS, cada uno con fuente |
| R2 | Nada inventado | ✅ | P-01..P-06 resueltos por JCPVN (E2, 2026-12-15) |
| R3 | NFR con métrica | ✅ | NFR-006/014/015 confirmados (E2) |
| R4 | Alcance y exclusiones | ✅ | 01 §1.4 |
| R5 | Conflictos visibles | ✅ | C-01..C-04 |
| R6 | Glosario | ✅ | 10 términos |
| A1 | Cobertura AC de FR | ✅ | 75/75 (script) |
| A2 | Casos de rotura del README | ✅ | F-01..F-04, AC-FR-026/027/032/036/047/083 |
| A3 | Valores límite | ✅ | saldo, límite crédito, TTL token |
| A4 | EARS para NFR/REG/OPS | ✅ | 26 criterios |
| S1 | FR → endpoint/job | ✅ | 03-specs/01 |
| S2 | Modelo con restricciones | ✅ | 03-specs/02 §4 |
| S3 | Máquina de estados | ✅ | 03-specs/03 §1 |
| S4 | Pipeline y rollback | ✅ | 03-specs/04 |
| S5 | SLO medibles / error budget | ✅ | SLO confirmados; error budget no definido, uso de demo (E2) |
| S6 | RPO/RTO | ✅ | No definidos, fuera de alcance (OPS-006, E2) |
| C1 | Contratos compilan (`tsc --strict`) | ✅ | verificado |
| C2 | Prueba de humo con ejemplos de AC | ✅ | IBAN, límites, TTL, transiciones |
| D1 | ADRs | ✅ | 7 |
| E1 | YAML válido | ✅ | `yaml.safe_load`; 5 dependencias, timeouts 5 s; sin circuit breaker (E2) |
| T1 | Matriz bidireccional | ✅ | script: matriz FR completa |

## 5. Condiciones abiertas
### 5.1 Bloqueantes por módulo
| ID | Tema | Responsable | Bloquea |
|---|---|---|---|
| P-01 | Límite diario de débito | JCPVN | ✅ Resuelto (E2) |
| P-02 | TIN por tipo de préstamo | JCPVN | ✅ Resuelto (E2) |
| P-03 | Plazo de expiración | JCPVN | ✅ Resuelto (E2) |
| P-04 | Mecanismo de liquidación de crédito | JCPVN | ✅ Resuelto (E2) |
| P-06 | Importe libre o fijo en tributos | JCPVN | ✅ Resuelto (E2) |
### 5.2 Conflictos
C-01 céntimos vs `saldo`; C-02 telemetría solo local; C-03 staging como Preview de Vercel; C-04 impersonación solo lectura. Responsable: JCPVN. **Los cuatro resueltos (E2, 2026-12-15).**
### 5.3 No bloqueantes
Todos resueltos (E2, 2026-12-15): P-05, OPS-006, timeouts y circuit breaker, migraciones, FR-079 (entra en el alcance).

## 6. Decisión
Decisión: 🟡 **APROBADO CON CONDICIONES** por JCPVN el 2026-12-14 (incluye decisión sobre C-01..C-04 como resueltos según la resolución propuesta; P-01..P-06 siguen abiertos). Puede empezar A.1 a A.5 y A.9; A.6 (liquidación/límite diario), A.8 (TIN, expiración) esperan P-01..P-04. Regla de reapertura: cualquier cambio de spec incrementa versión y necesita nueva firma.

**Actualización v0.2 (2026-12-15, E2):** JCPVN resolvió P-01..P-06 y C-01..C-04. No quedan condiciones abiertas; los bloques A.6 y A.8 ya no esperan decisiones. Estado: ✅ APROBADO, v0.2 firmada por JCPVN el 2026-12-15.

| Firma | Valida | Estado |
|---|---|---|
| JCPVN | Todo el paquete | ✅ Firmado 2026-12-14 v0.1 |
| JCPVN | Cambios v0.2 (ver CHANGELOG.md) | ✅ Firmado 2026-12-15 v0.2 |
