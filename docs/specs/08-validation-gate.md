# 08 — Gate de validación

> **Versión:** 0.1 · **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-14 · v0.1 (aprobado)
> La IA propone el estado; **la aprobación es solo humana**.

## 1–4. Comprobaciones
| # | Criterio | Estado | Evidencia |
|---|---|---|---|
| R1 | Requisitos con fuente | ✅ | 74 FR, 18 NFR, 2 REG, 6 OPS, cada uno con fuente |
| R2 | Nada inventado | 🟡 | Valores propuestos marcados ⏳ (P-01..P-06) |
| R3 | NFR con métrica | 🟡 | NFR-006/014/015 con propuesta por validar |
| R4 | Alcance y exclusiones | ✅ | 01 §1.4 |
| R5 | Conflictos visibles | ✅ | C-01..C-04 |
| R6 | Glosario | ✅ | 10 términos |
| A1 | Cobertura AC de FR | 🟡 | 69/74; 5 bloqueados por ⏳ y declarados en 02 |
| A2 | Casos de rotura del README | ✅ | F-01..F-04, AC-FR-026/027/032/036/047/083 |
| A3 | Valores límite | ✅ | saldo, límite crédito, TTL token |
| A4 | EARS para NFR/REG/OPS | ✅ | 26 criterios |
| S1 | FR → endpoint/job | ✅ | 03-specs/01 |
| S2 | Modelo con restricciones | ✅ | 03-specs/02 §4 |
| S3 | Máquina de estados | ✅ | 03-specs/03 §1 |
| S4 | Pipeline y rollback | ✅ | 03-specs/04 |
| S5 | SLO medibles / error budget | 🟡 | SLO propuestos, sin budget (⏳) |
| S6 | RPO/RTO | ⏳ | OPS-006 |
| C1 | Contratos compilan (`tsc --strict`) | ✅ | verificado |
| C2 | Prueba de humo con ejemplos de AC | ✅ | IBAN, límites, TTL, transiciones |
| D1 | ADRs | ✅ | 7 |
| E1 | YAML válido | ✅ | `yaml.safe_load`; 5 dependencias, circuit breaker/timeout PENDIENTE |
| T1 | Matriz bidireccional | ✅ | script: matriz FR completa |

## 5. Condiciones abiertas
### 5.1 Bloqueantes por módulo
| ID | Tema | Responsable | Bloquea |
|---|---|---|---|
| P-01 | Límite diario de débito | JCPVN | FR-044 |
| P-02 | TIN por tipo de préstamo | JCPVN | FR-078 |
| P-03 | Plazo de expiración | JCPVN | FR-077 |
| P-04 | Mecanismo de liquidación de crédito | JCPVN | FR-046 |
| P-06 | Importe libre o fijo en tributos | JCPVN | FR-061 (parcial) |
### 5.2 Conflictos
C-01 céntimos vs `saldo`; C-02 telemetría solo local; C-03 staging como Preview de Vercel; C-04 impersonación solo lectura. Responsable: JCPVN.
### 5.3 No bloqueantes
P-05 (valores propuestos de NFR/REG), OPS-006, timeouts y circuit breaker (YAML), estrategia de migraciones, FR-079 (adjuntos, prioridad S).

## 6. Decisión
Decisión: 🟡 **APROBADO CON CONDICIONES** por JCPVN el 2026-12-14 (incluye decisión sobre C-01..C-04 como resueltos según la resolución propuesta; P-01..P-06 siguen abiertos). Puede empezar A.1 a A.5 y A.9; A.6 (liquidación/límite diario), A.8 (TIN, expiración) esperan P-01..P-04. Regla de reapertura: cualquier cambio de spec incrementa versión y necesita nueva firma.

| Firma | Valida | Estado |
|---|---|---|
| JCPVN | Todo el paquete | ✅ Firmado 2026-12-14 v0.1 |
