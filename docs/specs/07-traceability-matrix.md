# 07 — Matriz de trazabilidad

> **Versión:** 0.2 · **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-15 · v0.2 (aprobado)

Leyenda: Spec = `03-specs/01` funcional (F), `02` estructural (E), `03` comportamental (C), `04` operativa (O). Estados: ✅ cubierto, ⏳ bloqueado por pendiente.

## 1. FR

| Req | Fuente | AC | Spec | Contrato | ADR | Resiliencia | Estado |
|---|---|---|---|---|---|---|---|
| FR-001 | I, F10 | AC-FR-001-1, AC-FR-001-2 | F, E (auth) | — | ADR-003 | email | ✅ |
| FR-002 | P A.3 | AC-FR-002-1 | F, E (auth) | — | ADR-003 | email | ✅ |
| FR-003 | P §6.2, A.3 | AC-FR-003-1 | F, E (auth) | tokenIsValid | ADR-003 | email | ✅ |
| FR-004 | P A.3 | AC-FR-004-1 | F, E (auth) | — | ADR-003 | email | ✅ |
| FR-005 | P A.3, E2 | AC-FR-005-1, AC-FR-005-2 | F, E (auth) | — | ADR-003 | email | ✅ |
| FR-006 | P A.11 | AC-FR-006-1 | F, E (auth) | — | ADR-003 | email | ✅ |
| FR-007 | E1/Q18 | AC-FR-007-1 | F, E (auth) | — | ADR-003 | email | ✅ |
| FR-008 | R, P §5 | AC-FR-008-1 | F, E (auth) | — | ADR-003 | email | ✅ |
| FR-009 | P A.3 | AC-FR-009-1, AC-FR-009-2 | F, E (auth) | — | ADR-003 | email | ✅ |
| FR-010 | I, E1/Q5 | AC-FR-010-1, AC-FR-010-2 | F, E (cuentas) | isValidIbanEs, ibanEs | ADR-001 | mongodb | ✅ |
| FR-011 | I | AC-FR-011-1 | F, E (cuentas) | — | ADR-001 | mongodb | ✅ |
| FR-012 | P A.4 | AC-FR-012-1 | F, E (cuentas) | — | ADR-001 | mongodb | ✅ |
| FR-013 | E1/Q6 | AC-FR-013-1 | F, E (cuentas) | — | ADR-001 | mongodb | ✅ |
| FR-014 | P A.4 | AC-FR-014-1 | F, E (cuentas) | — | ADR-001 | mongodb | ✅ |
| FR-020 | P A.2 | AC-FR-020-1 | F, E (ledger) | Ledger.postOperation | ADR-001, ADR-002 | mongodb | ✅ |
| FR-021 | P §0 | AC-FR-021-1 | F, E (ledger) | Ledger.postOperation | ADR-001, ADR-002 | mongodb | ✅ |
| FR-022 | I, E1/Q4 | AC-FR-022-1 | F, E (ledger) | assertTransferBalanced | ADR-001, ADR-002 | mongodb | ✅ |
| FR-023 | E1/Q4 | AC-FR-023-1 | F, E (ledger) | — | ADR-001, ADR-002 | mongodb | ✅ |
| FR-024 | I | AC-FR-024-1 | F, E (ledger) | canDebit | ADR-001, ADR-002 | mongodb | ✅ |
| FR-025 | P A.4 | AC-FR-025-1 | F, E (ledger) | — | ADR-001, ADR-002 | mongodb | ✅ |
| FR-026 | R | AC-FR-026-1 | F, E (ledger) | — | ADR-001, ADR-002 | mongodb | ✅ |
| FR-027 | R, E1/Q2 | AC-FR-027-1 | F, E (ledger) | assertAccountInvariants | ADR-001, ADR-002 | mongodb | ✅ |
| FR-028 | E1/Q1,Q3 | AC-FR-028-1 | F, E (ledger) | assertAccountInvariants | ADR-001, ADR-002 | mongodb | ✅ |
| FR-030 | I, E1/Q11 | AC-FR-030-1 | F, E (depositos) | — | ADR-002 | stripe | ✅ |
| FR-031 | P A.5 | AC-FR-031-1 | F, E (depositos) | — | ADR-002 | stripe | ✅ |
| FR-032 | R | AC-FR-032-1 | F, E (depositos) | — | ADR-002 | stripe | ✅ |
| FR-033 | P A.5 | AC-FR-033-1 | F, E (depositos) | — | ADR-002 | stripe | ✅ |
| FR-034 | I, E1/Q12 | AC-FR-034-1 | F, E (depositos) | — | ADR-002 | stripe | ✅ |
| FR-035 | I | AC-FR-035-1 | F, E (depositos) | — | ADR-002 | stripe | ✅ |
| FR-036 | R | AC-FR-036-1 | F, E (depositos) | — | ADR-002 | stripe | ✅ |
| FR-040 | I, I2 | AC-FR-040-1 | F, E (tarjetas) | — | ADR-001 | mongodb | ✅ |
| FR-041 | P §3 | AC-FR-041-1 | F, E (tarjetas) | — | ADR-001 | mongodb | ✅ |
| FR-042 | I | AC-FR-042-1 | F, E (tarjetas) | — | ADR-001 | mongodb | ✅ |
| FR-043 | E1/Q8 | AC-FR-043-1 | F, E (tarjetas) | — | ADR-001 | mongodb | ✅ |
| FR-044 | E1/Q7, E2/P-01 | AC-FR-044-1, AC-FR-044-2 | F, E (tarjetas) | — | ADR-001 | mongodb | ✅ |
| FR-045 | E1/Q7 | AC-FR-045-1 | F, E (tarjetas) | — | ADR-001 | mongodb | ✅ |
| FR-046 | E1/Q7, E2/P-04 | AC-FR-046-1, AC-FR-046-2 | F, E (tarjetas) | — | ADR-001 | mongodb | ✅ |
| FR-047 | I | AC-FR-047-1 | F, E (tarjetas) | creditPurchaseAllowed | ADR-001 | mongodb | ✅ |
| FR-048 | P A.6 | AC-FR-048-1 | F, E (tarjetas) | — | ADR-001 | mongodb | ✅ |
| FR-049 | I2 | AC-FR-049-1 | F, E (tarjetas) | — | ADR-001 | mongodb | ✅ |
| FR-050 | I | AC-FR-050-1 | F, E (mandatos) | — | ADR-002 | mongodb | ✅ |
| FR-051 | I2 | AC-FR-051-1 | F, E (mandatos) | — | ADR-002 | mongodb | ✅ |
| FR-052 | P A.7 | AC-FR-052-1 | F, E (mandatos) | — | ADR-002 | mongodb | ✅ |
| FR-053 | E1/Q10 | AC-FR-053-1 | F, E (mandatos) | — | ADR-002 | mongodb | ✅ |
| FR-054 | P A.7 | AC-FR-054-1 | F, E (mandatos) | — | ADR-002 | mongodb | ✅ |
| FR-055 | I, FR-027 | AC-FR-055-1 | F, E (mandatos) | — | ADR-002 | mongodb | ✅ |
| FR-060 | I, E1/Q9 | AC-FR-060-1 | F, E (tributos) | — | ADR-004 | object_storage | ✅ |
| FR-061 | I, E2/P-06 | AC-FR-061-1 | F, E (tributos) | — | ADR-004 | object_storage | ✅ |
| FR-062 | I2 | AC-FR-062-1 | F, E (tributos) | — | ADR-004 | object_storage | ✅ |
| FR-063 | P A.7 | AC-FR-063-1 | F, E (tributos) | — | ADR-004 | object_storage | ✅ |
| FR-064 | E1/Q19, E2/F-07 | AC-FR-064-1, AC-FR-064-2 | F, E (tributos) | — | ADR-004 | object_storage | ✅ |
| FR-065 | P A.7 | AC-FR-065-1 | F, E (tributos) | — | ADR-004 | object_storage | ✅ |
| FR-070 | I, E1/Q15 | AC-FR-070-1 | F, E (prestamos) | — | ADR-002 | object_storage | ✅ |
| FR-071 | I2, E1/Q13 | AC-FR-071-1 | F, E (prestamos) | — | ADR-002 | object_storage | ✅ |
| FR-072 | I, E1/Q13 | AC-FR-072-1 | F, E (prestamos) | LoanService.accept | ADR-002 | object_storage | ✅ |
| FR-073 | P A.8 | AC-FR-073-1 | F, E (prestamos) | LoanService.accept | ADR-002 | object_storage | ✅ |
| FR-074 | P A.8 | AC-FR-074-1 | F, E (prestamos) | canTransitionLoan | ADR-002 | object_storage | ✅ |
| FR-075 | P A.8 | AC-FR-075-1 | F, E (prestamos) | LoanService.accept | ADR-002 | object_storage | ✅ |
| FR-076 | P A.8 | AC-FR-076-1 | F, E (prestamos) | — | ADR-002 | object_storage | ✅ |
| FR-077 | E1/Q13, E2/P-03 | AC-FR-077-1 | F, E (prestamos) | loanIsExpired | ADR-002 | object_storage | ✅ |
| FR-078 | E1/Q14, E2/P-02 | AC-FR-078-1, AC-FR-078-2 | F, E (prestamos) | amortizationSchedule | ADR-002 | object_storage | ✅ |
| FR-079 | E1/Q19 | AC-FR-079-1, AC-FR-079-2 | F, E (prestamos) | — | ADR-002 | object_storage | ✅ |
| FR-080 | P A.9 | AC-FR-080-1 | F, E (admin) | — | ADR-003 | mongodb | ✅ |
| FR-081 | I2 | AC-FR-081-1 | F, E (admin) | — | ADR-003 | mongodb | ✅ |
| FR-082 | E1/Q17 | AC-FR-082-1 | F, E (admin) | — | ADR-003 | mongodb | ✅ |
| FR-083 | E1/Q16 | AC-FR-083-1 | F, E (admin) | — | ADR-003 | mongodb | ✅ |
| FR-084 | E1/Q17 | AC-FR-084-1 | F, E (admin) | — | ADR-003 | mongodb | ✅ |
| FR-085 | P A.9 | AC-FR-085-1 | F, E (admin) | — | ADR-003 | mongodb | ✅ |
| FR-086 | P A.9 | AC-FR-086-1 | F, E (admin) | — | ADR-003 | mongodb | ✅ |
| FR-090 | I, P §3 | AC-FR-090-1 | F, E (transversal) | — | ADR-004 | mongodb | ✅ |
| FR-091 | I, P §3 | AC-FR-091-1 | F, E (transversal) | — | ADR-004 | mongodb | ✅ |
| FR-092 | P A.10 | AC-FR-092-1 | F, E (transversal) | — | ADR-004 | mongodb | ✅ |
| FR-093 | P A.10 | AC-FR-093-1 | F, E (transversal) | — | ADR-004 | mongodb | ✅ |
| FR-094 | P A.1 | AC-FR-094-1 | F, E (transversal) | — | ADR-004 | mongodb | ✅ |

## 2. NFR

| Req | Fuente | EARS | Spec/SLO | ADR | Estado |
|---|---|---|---|---|---|
| NFR-001 | P §0 | EARS-NFR-001-1 | C/O | ADR-001..007 | ✅ |
| NFR-002 | P §0 | EARS-NFR-002-1 | C/O | ADR-001..007 | ✅ |
| NFR-003 | P §0 | EARS-NFR-003-1 | C/O | ADR-001..007 | ✅ |
| NFR-004 | R | EARS-NFR-004-1 | C/O | ADR-001..007 | ✅ |
| NFR-005 | P A.11 | EARS-NFR-005-1 | C/O | ADR-001..007 | ✅ |
| NFR-006 | P A.11, E2/P-05 | EARS-NFR-006-1 | C/O | ADR-001..007 | ✅ |
| NFR-007 | P A.10 | EARS-NFR-007-1 | C/O | ADR-001..007 | ✅ |
| NFR-008 | P §6.2 | EARS-NFR-008-1 | C/O | ADR-001..007 | ✅ |
| NFR-009 | P §2 | EARS-NFR-009-1 | C/O | ADR-001..007 | ✅ |
| NFR-010 | CON-06 | EARS-NFR-010-1 | C/O | ADR-001..007 | ✅ |
| NFR-011 | P B.6 | EARS-NFR-011-1 | C/O | ADR-001..007 | ✅ |
| NFR-012 | CON-09 | EARS-NFR-012-1 | C/O | ADR-001..007 | ✅ |
| NFR-013 | P §2 | EARS-NFR-013-1 | C/O | ADR-001..007 | ✅ |
| NFR-014 | E2/P-05 | EARS-NFR-014-1 | C/O | ADR-001..007 | ✅ |
| NFR-015 | E2/P-05 | EARS-NFR-015-1 | C/O | ADR-001..007 | ✅ |
| NFR-016 | R, P §0 | EARS-NFR-016-1 | C/O | ADR-001..007 | ✅ |
| NFR-017 | P §6.1 | EARS-NFR-017-1 | C/O | ADR-001..007 | ✅ |
| NFR-018 | P §0 | EARS-NFR-018-1 | C/O | ADR-001..007 | ✅ |

## 3. REG

| Req | Fuente | EARS | Estado |
|---|---|---|---|
| REG-001 | I, E1/Q11, E2/P-05 | EARS-REG-001-1 | ✅ |
| REG-002 | P §6.1, E2/P-05 | EARS-REG-002-1 | ✅ |

## 4. OPS

| Req | Fuente | EARS | Spec | ADR | Estado |
|---|---|---|---|---|---|
| OPS-001 | P B.3 | EARS-OPS-001-1 | O | ADR-006 | ✅ |
| OPS-002 | P B | EARS-OPS-002-1, EARS-OPS-002-2 | O | ADR-006 | ✅ |
| OPS-003 | P A.10, B.3 | EARS-OPS-003-1 | O | ADR-006 | ✅ |
| OPS-004 | P B.6 | EARS-OPS-004-1 | O | ADR-006 | ✅ |
| OPS-005 | P B.3 | EARS-OPS-005-1 | O | ADR-006 | ✅ |
| OPS-006 | E2/P-05 | — | O | ADR-006 | n/a |

## 5. Hacia atrás
| Artefacto | Requisitos |
|---|---|
| ADR-001 | FR-020, FR-027, FR-028, NFR-004 |
| ADR-002 | FR-021, FR-026, FR-032, NFR-002, NFR-003 |
| ADR-003 | FR-001–009, NFR-006 |
| ADR-004 | NFR-012, NFR-013 |
| ADR-005 | NFR-018, KPI-03 |
| ADR-006 | OPS-001–005 |
| ADR-007 | NFR-010, NFR-011 |
| `04-contracts.ts` | FR-003, 005, 010, 022, 024, 027, 028, 047, 072–075, 077, 078, NFR-001, 004 |
| Dependencias YAML (5) | ver `06-resilience-spec.yaml` |
Artefactos huérfanos: ninguno.

## 6. Requisito → KPI
KPI-01 ← NFR-004, FR-028 · KPI-02 ← FR-001..094 · KPI-03 ← criterios E2E de A.11.

## 7. Resumen de cobertura (contado por script)
| Tipo | Total | Con AC/EARS | Pendientes ⏳ | ⚠️ |
|---|---|---|---|---|
| FR | 74 | 74 | 0 | 0 |
| NFR | 18 | 18 | 0 | 0 |
| REG | 2 | 2 | 0 | 0 |
| OPS | 6 | 5 | 0 (OPS-006 no definido, fuera de alcance) | 0 |
Conflictos C-01..C-04: resueltos (E2, 2026-12-15).
