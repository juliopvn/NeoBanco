# 07 — Matriz de trazabilidad

> **Versión:** 0.20 · **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-17 · v0.20 (aprobado)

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
| FR-095 | E2/A.6, P §3 | AC-FR-095-1, AC-FR-095-2 | F, E (tarjetas) | — | ADR-001 | mongodb | ✅ |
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
| FR-070 | I, E1/Q15 | AC-FR-070-1, AC-FR-070-2 | F, E (prestamos) | — | ADR-002 | object_storage | ✅ |
| FR-071 | I2, E1/Q13 | AC-FR-071-1 | F, E (prestamos) | — | ADR-002 | object_storage | ✅ |
| FR-072 | I, E1/Q13 | AC-FR-072-1 | F, E (prestamos) | LoanService.accept | ADR-002 | object_storage | ✅ |
| FR-073 | P A.8 | AC-FR-073-1, AC-FR-073-2 | F, E (prestamos) | LoanService.accept | ADR-002 | object_storage | ✅ |
| FR-074 | P A.8 | AC-FR-074-1 | F, E (prestamos) | canTransitionLoan | ADR-002 | object_storage | ✅ |
| FR-075 | P A.8 | AC-FR-075-1 | F, E (prestamos) | LoanService.accept | ADR-002 | object_storage | ✅ |
| FR-076 | P A.8 | AC-FR-076-1 | F, E (prestamos) | — | ADR-002 | object_storage | ✅ |
| FR-077 | E1/Q13, E2/P-03 | AC-FR-077-1 | F, E (prestamos) | loanIsExpired | ADR-002 | object_storage | ✅ |
| FR-078 | E1/Q14, E2/P-02 | AC-FR-078-1, AC-FR-078-2 | F, E (prestamos) | amortizationSchedule | ADR-002 | object_storage | ✅ |
| FR-079 | E1/Q19 | AC-FR-079-1, AC-FR-079-2, AC-FR-079-3, AC-FR-079-4 | F, E (prestamos) | — | ADR-002 | object_storage | ✅ |
| FR-080 | P A.9 | AC-FR-080-1, AC-FR-080-2 | F, E (admin) | — | ADR-003 | mongodb | ✅ |
| FR-081 | I2 | AC-FR-081-1, AC-FR-081-2 | F, E (admin) | — | ADR-003 | mongodb | ✅ |
| FR-082 | E1/Q17 | AC-FR-082-1 | F, E (admin) | — | ADR-003 | mongodb | ✅ |
| FR-083 | E1/Q16 | AC-FR-083-1, AC-FR-083-2 | F, E (admin) | — | ADR-003 | mongodb | ✅ |
| FR-084 | E1/Q17 | AC-FR-084-1 | F, E (admin) | — | ADR-003 | mongodb | ✅ |
| FR-085 | P A.9 | AC-FR-085-1, AC-FR-085-2 | F, E (admin) | — | ADR-003 | mongodb | ✅ |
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
| FR | 75 | 75 | 0 | 0 |
| NFR | 18 | 18 | 0 | 0 |
| REG | 2 | 2 | 0 | 0 |
| OPS | 6 | 5 | 0 (OPS-006 no definido, fuera de alcance) | 0 |
Conflictos C-01..C-04: resueltos (E2, 2026-12-15).

## 8. Cobertura por tests (añadida en v0.3; se amplía en cada fase)

Solo lo ejecutado y en verde a cierre de A.12. Un requisito aparece como **parcial** si el test cubre su regla de dominio pero aún no existe el endpoint o la pantalla (fases posteriores).

| Req | Test(s) | Fase | Cobertura |
|---|---|---|---|
| FR-010 | `src/domain/domain.test.ts` (IBAN ES), `tests/integration/esquema.test.ts` (IBAN único), `tests/e2e/cuentas.spec.ts` (alta por UI) | A.2–A.4 | ✅ |
| FR-014 | `tests/integration/ledger.test.ts`, `tests/integration/cuentas.test.ts` (depósito, retirada y transferencia sobre cuenta cerrada) | A.2–A.4 | ✅ |
| FR-020 | `src/domain/domain.test.ts`, `tests/integration/ledger.test.ts` | A.2 | ✅ |
| FR-021 | `tests/integration/ledger.test.ts` (idempotencia secuencial, paralela y con conflicto) | A.2 | ✅ |
| FR-026 | `tests/integration/ledger.test.ts` (abono a cuenta inexistente o cerrada revierte el cargo) | A.2 | ✅ a nivel de libro |
| FR-027 | `ledger.test.ts`, `esquema.test.ts` (`$jsonSchema`), `domain.test.ts` | A.2 | ✅ |
| FR-036 | `tests/integration/ledger.test.ts` (20 × 3000 sobre 10000; 2 × 6000) | A.2 | ✅ a nivel de libro |
| FR-090 | `esquema.test.ts` (auditoría), `domain.test.ts` | A.2 | ✅ |
| FR-091 | `tests/integration/esquema.test.ts` (integridad referencial) | A.2 | ✅ |
| NFR-001 | `src/domain/domain.test.ts`, `ledger.test.ts` (decimales y cero), `esquema.test.ts` | A.2 | ✅ |
| NFR-002 | `tests/integration/ledger.test.ts`, `servicios.test.ts` (rollback de Mongo) | A.1–A.2 | ✅ |
| NFR-003 | `tests/integration/ledger.test.ts` | A.2 | ✅ |
| NFR-004 | `tests/integration/ledger.test.ts` (300 operaciones aleatorias y verificador) | A.2 | ✅ |
| NFR-008 | `src/infrastructure/config.test.ts` (incluye la validación por `APP_ENV` de B.2: valores de local rechazados fuera de local y base de otro entorno) | A.1, B.2 | ✅ |
| NFR-013 | regla ESLint de `src/domain` + `domain.test.ts` sin I/O | A.1–A.2 | ✅ |
| NFR-009 | `tests/integration/mongo-singleton.test.ts` (20 llamadas concurrentes, mismo cliente) | A.3 | ✅ |
| FR-001 | `tests/integration/auth.test.ts` (email en Mailpit; inexistente sin envío), `tests/e2e/auth.spec.ts` (flujo completo) | A.3 | ✅ (en staging, B.4, JCPVN comprobó a mano el login de admin y de usuario demo con el correo real de Resend, 2026-12-17; en producción, B.5, también comprobado a mano por JCPVN el 2026-12-17) |
| FR-002 | `tests/integration/auth.test.ts` (en base solo el hash) | A.3 | ✅ |
| FR-003 | `src/domain/auth.test.ts` (14/15/16 min), `tests/integration/auth.test.ts` | A.3 | ✅ |
| FR-004 | `tests/integration/auth.test.ts` (reutilización y 10 canjes simultáneos), `tests/e2e/auth.spec.ts` | A.3 | ✅ |
| FR-005 | `src/domain/auth.test.ts`, `src/infrastructure/session.test.ts` (7 d, firma), `tests/e2e/auth.spec.ts` (httpOnly, SameSite=Lax) | A.3 | ✅ |
| FR-006 | `tests/integration/auth.test.ts` (sexta solicitud), `tests/e2e/auth.spec.ts` (429) | A.3 | ✅ |
| FR-007 | `tests/integration/seed.test.ts` (un solo admin con `ADMIN_EMAIL`, sin DNI, dos y tres ejecuciones; usuario no admin con ese email: se niega) | A.10 | ✅ |
| FR-008 | `tests/integration/auth.test.ts` (`loadOwnedAccount`), `tests/integration/cuentas.test.ts` (detalle, cierre y transferencia ajenos), `tests/e2e/cuentas.spec.ts` (404 por API y página) | A.3–A.4 | ✅ |
| FR-009 | `tests/e2e/auth.spec.ts` (401 sin sesión, redirección a `/login`, cookie manipulada), `tests/e2e/admin.spec.ts` y las demás e2e (403 por rol en rutas de usuario y de admin) | A.3–A.9 | ✅ (la app usa route handlers; no hay server actions) |
| NFR-006 | los mismos que FR-006 | A.3 | ✅ |
| FR-011 | `tests/integration/cuentas.test.ts` (Ana ve 2, no la de Bruno), `tests/e2e/cuentas.spec.ts` | A.4 | ✅ |
| FR-012 | `tests/integration/cuentas.test.ts` (25 movimientos, página 3 = 5; orden; tamaño fuera de rango) | A.4 | ✅ |
| FR-013 | `src/domain/cuentas.test.ts`, `tests/integration/cuentas.test.ts` (tabla de cierre y carrera con depósito), `tests/e2e/cuentas.spec.ts` | A.4 | ✅ |
| FR-022 | `tests/integration/cuentas.test.ts` (A=7500, B=2500, mismo `operacionId`), `tests/e2e/cuentas.spec.ts` | A.4 | ✅ |
| FR-023 | `tests/integration/cuentas.test.ts` (externa: solo el cargo) | A.4 | ✅ |
| FR-024 | `tests/integration/cuentas.test.ts` (9999/10000/10001), `tests/e2e/cuentas.spec.ts` | A.4 | ✅ |
| FR-025 | `tests/integration/cuentas.test.ts` (también con IBAN con espacios y minúsculas), `tests/e2e/cuentas.spec.ts` | A.4 | ✅ |
| FR-026 | `tests/integration/cuentas.test.ts` (destino cerrado revierte el cargo) | A.4 | ✅ |
| FR-027 | `tests/integration/cuentas.test.ts` (5 transferencias concurrentes de 3000 sobre 10000) | A.4 | ✅ |
| FR-028 | `tests/integration/cuentas.test.ts` (invariante saldo == Σ movimientos al final) | A.4 | ✅ |
| FR-030 | `tests/integration/stripe.test.ts` (depósito pendiente sin cambiar saldo; cuenta ajena, cerrada, importes inválidos y mínimo de 50 céntimos), `tests/e2e/depositos.spec.ts` (503 sin claves) | A.5, A.12 | ✅ contra Stripe en modo test (A.12): sesión de Checkout real creada, pago con la tarjeta de prueba en la página de Stripe y abono por el webhook reenviado con Stripe CLI. Probado también en staging (B.4): webhook en la URL pública y depósito de prueba hecho por JCPVN el 2026-12-17 (claves de prueba). En producción (B.5): depósito de prueba hecho por JCPVN el 2026-12-17 con el webhook de producción; el sandbox de Stripe es de **modo prueba**, sin claves reales (live) |
| FR-031 | `tests/integration/stripe.test.ts` (abono con movimiento `deposito`, pagos asíncronos, sesión caducada), `tests/e2e/depositos.spec.ts` (webhook firmado contra la ruta) | A.5 | ✅ |
| FR-032 | `tests/integration/stripe.test.ts` (3 entregas seguidas, 8 simultáneas, completed + async, caída entre abono y marca), `tests/e2e/depositos.spec.ts` | A.5 | ✅ |
| FR-033 | `tests/integration/stripe.test.ts` (cuerpo alterado, otro secreto, firma ausente o vacía, firma antigua), `tests/e2e/depositos.spec.ts` (400) | A.5 | ✅ |
| FR-034 | `tests/integration/stripe.test.ts` (3000 de 10000 → 7000, tipo `retirada`), `tests/e2e/depositos.spec.ts` | A.5 | ✅ |
| FR-035 | `tests/integration/stripe.test.ts` (10000 sí, 10001 no), `tests/e2e/depositos.spec.ts` | A.5 | ✅ |
| FR-036 | `tests/integration/stripe.test.ts` (2 × 6000 simultáneas; 10 × 3000) | A.5 | ✅ |
| FR-040 | `tests/integration/tarjetas.test.ts` (alta, ajena, cerrada), `tests/e2e/tarjetas.spec.ts` | A.6 | ✅ |
| FR-041 | `src/domain/tarjetas.test.ts` (máscara), `tests/integration/tarjetas.test.ts` (ningún número largo en documento ni DTO), `tests/e2e/tarjetas.spec.ts` (API sin números largos) | A.6 | ✅ |
| FR-042 | `src/domain/tarjetas.test.ts`, `tests/integration/tarjetas.test.ts` (sin límite, 0, negativo, decimal) | A.6 | ✅ |
| FR-043 | `tests/integration/tarjetas.test.ts`, `tests/e2e/tarjetas.spec.ts` (simulador) | A.6 | ✅ |
| FR-044 | `tests/integration/tarjetas.test.ts` (4000+1000/1001; cambio de día UTC a las 00:00:00.000; 10 compras simultáneas), `tests/e2e/tarjetas.spec.ts` | A.6 | ✅ |
| FR-045 | `tests/integration/tarjetas.test.ts` (12000 + 8000; el saldo no cambia) | A.6 | ✅ |
| FR-046 | `tests/integration/tarjetas.test.ts` (8000 → A=2000; sin saldo no cambia nada; repetida; compras simultáneas), `tests/e2e/tarjetas.spec.ts` | A.6 | ✅ |
| FR-047 | `tests/integration/tarjetas.test.ts` (19000 + 1000/1001; 10 × 3000), `tests/e2e/tarjetas.spec.ts` | A.6 | ✅ |
| FR-048 | `tests/integration/tarjetas.test.ts` (500, compra 501; 5 × 1000 con 3000) | A.6 | ✅ |
| FR-049 | `tests/integration/tarjetas.test.ts` (débito y crédito, paginados), `tests/e2e/tarjetas.spec.ts` | A.6 | ✅ |
| FR-095 | `tests/integration/tarjetas.test.ts` (cancelar, crédito con deuda, cerrar cuenta, carrera con una compra) | A.6 | ✅ |
| FR-013 (cierre con servicios reales) | `tests/integration/cuentas.test.ts` (tarjetas y mandatos creados por sus servicios; cancelar desbloquea el cierre) | A.4, A.8-limpieza | ✅ |
| FR-050 | `tests/integration/mandatos-tributos.test.ts` (alta, referencia repetida, cuenta ajena o cerrada), `src/domain/mandatos.test.ts`, `tests/e2e/mandatos-tributos.spec.ts` | A.7 | ✅ |
| FR-051 | `tests/integration/mandatos-tributos.test.ts` (IBAN de cada mandato), `tests/e2e/mandatos-tributos.spec.ts` | A.7 | ✅ |
| FR-052 | `tests/integration/mandatos-tributos.test.ts` (cancelar, doble cancelación, ajeno, cierre de cuenta), `tests/e2e/mandatos-tributos.spec.ts` | A.7 | ✅ |
| FR-053 | `tests/integration/mandatos-tributos.test.ts` (4500 sobre 10000; solo admin; idempotente; carrera con la cancelación), `tests/e2e/mandatos-tributos.spec.ts` | A.7 | ✅ (pantalla del admin en A.9) |
| FR-054 | `tests/integration/mandatos-tributos.test.ts`, `tests/e2e/mandatos-tributos.spec.ts` (`MANDATE_CANCELLED`) | A.7 | ✅ |
| FR-055 | `tests/integration/mandatos-tributos.test.ts` (10000 sí, 10001 no), `tests/e2e/mandatos-tributos.spec.ts` | A.7 | ✅ |
| FR-060 | `tests/integration/mandatos-tributos.test.ts` (catálogo) | A.7, A.10 | ✅ (el seed carga el catálogo: `tests/integration/seed.test.ts`) |
| FR-061 | `tests/integration/mandatos-tributos.test.ts` (8000 con REF-123; idempotencia; validaciones), `src/domain/mandatos.test.ts`, `tests/e2e/mandatos-tributos.spec.ts` | A.7 | ✅ |
| FR-062 | `tests/integration/mandatos-tributos.test.ts`, `tests/e2e/mandatos-tributos.spec.ts` (cuenta visible en el pago) | A.7 | ✅ |
| FR-063 | `tests/integration/mandatos-tributos.test.ts` (10001 con 10000), `tests/e2e/mandatos-tributos.spec.ts` | A.7 | ✅ |
| FR-064 | `tests/integration/mandatos-tributos.test.ts` (PDF real en RustFS; S3 caído; clave guardada pero ilegible; caracteres no admitidos), `tests/e2e/mandatos-tributos.spec.ts` | A.7 | ✅ |
| FR-065 | `tests/integration/mandatos-tributos.test.ts` (Bruno y admin: NOT_FOUND), `tests/e2e/mandatos-tributos.spec.ts` (404, 403, 401) | A.7 | ✅ |
| FR-070 | `src/domain/prestamos.test.ts` (límites), `tests/integration/prestamos.test.ts` (solicitar, rangos, cuenta ajena o cerrada), `tests/e2e/prestamos.spec.ts` | A.8 | ✅ |
| FR-071 | `tests/integration/prestamos.test.ts` (aprobar, rechazar con motivo, sin motivo, dos admin a la vez), `tests/e2e/prestamos.spec.ts` | A.8 | ✅ (listado del admin y pantalla en A.9, FR-080) |
| FR-072 | `tests/integration/prestamos.test.ts`, `tests/e2e/prestamos.spec.ts` | A.8 | ✅ |
| FR-073 | `tests/integration/prestamos.test.ts` (aceptar 100000: A sube 100000 en una operación; cuenta destino cerrada revierte), `tests/e2e/prestamos.spec.ts` | A.8 | ✅ |
| FR-074 | `src/domain/prestamos.test.ts` (25 combinaciones), `tests/integration/prestamos.test.ts` (7 transiciones inválidas), `tests/e2e/prestamos.spec.ts` | A.8 | ✅ |
| FR-075 | `tests/integration/prestamos.test.ts` (dos veces, 8 simultáneas con claves distintas, 8 con la misma), `tests/e2e/prestamos.spec.ts` | A.8 | ✅ |
| FR-076 | `tests/integration/prestamos.test.ts` (usuario no admin, admin sobre solicitud propia), `tests/e2e/prestamos.spec.ts` (403) | A.8 | ✅ |
| FR-077 | `src/domain/prestamos.test.ts`, `tests/integration/prestamos.test.ts` (6 d 23 h 59 min / 7 d / 8 d; al consultar; carrera con la aceptación) | A.8 | ✅ |
| FR-078 | `src/domain/prestamos.test.ts` (TIN; 100000 a 12 meses: 8699/8697/104386; invariantes del cuadro), `tests/integration/prestamos.test.ts`, `tests/e2e/prestamos.spec.ts` | A.8 | ✅ |
| FR-079 | `src/domain/prestamos.test.ts` (tipo, firma, 4 MB, nombre), `tests/integration/prestamos.test.ts` (RustFS real; admin y solicitante; ajeno; máximo 5 con 8 subidas simultáneas; solo en solicitado), `tests/e2e/prestamos.spec.ts` | A.8 | ✅ |
| FR-080 | `tests/integration/admin.test.ts` (usuarios sin DNI y con nº de cuentas, cuentas con titular, préstamos por estado y expiración, mandatos activos, paginación, FORBIDDEN para no admin), `tests/e2e/admin.spec.ts` (paginación visual: 10 por página, Siguiente/Anterior, página inválida o inexistente) | A.9 | ✅ |
| FR-081 | `tests/integration/admin.test.ts` (inicio, a quién, una activa por admin, sesión efectiva), `tests/e2e/admin.spec.ts` | A.9 | ✅ |
| FR-082 | `tests/e2e/admin.spec.ts` (banner en cuentas, tarjetas, mandatos, tributos, préstamos y detalle; desaparece al salir) | A.9 | ✅ |
| FR-083 | `tests/integration/admin.test.ts` (17 operaciones de escritura rechazadas sin cambiar ningún dato; la lectura funciona), `tests/e2e/admin.spec.ts` (proxy: transferir, retirar, abrir cuenta, tarjetas, préstamos y cerrar sesión; pantalla) | A.9 | ✅ |
| FR-084 | `tests/integration/admin.test.ts`, `tests/e2e/admin.spec.ts` (inicio y fin en `auditoriaImpersonacion`) | A.9 | ✅ |
| FR-085 | `tests/integration/admin.test.ts` (fin, doble salida, revocación en servidor), `tests/e2e/admin.spec.ts` | A.9 | ✅ |
| FR-086 | `tests/integration/admin.test.ts` (FORBIDDEN y sin registro), `tests/e2e/admin.spec.ts` (403, sin registro, `/admin` redirige) | A.9 | ✅ |
| FR-053 (pantalla) | `tests/e2e/admin.spec.ts` (cargo de 45 € desde `/admin`) | A.9 | ✅ |
| FR-092 | `tests/integration/seed.test.ts` (datos por servicios de dominio, invariante saldo == Σ movimientos, idempotente a la segunda y tercera ejecución), CLI probado a mano dos veces sobre una base temporal | A.10 | ✅ |
| FR-093 | `tests/integration/seed.test.ts` (con `APP_ENV=production` aborta sin borrar; local y staging vacían y se puede volver a sembrar), CLI probado con `APP_ENV=production` | A.10 | ✅ |
| NFR-007 | `src/infrastructure/observability/observability.test.ts` (DNI, email, tarjeta, tokens, claves sensibles, errores), `tests/integration/logs.test.ts` (recorrido completo: 0 apariciones de DNI, email, número de tarjeta ni token) | A.10 | ✅ |
| NFR-010 | `src/infrastructure/observability/observability.test.ts` (`OTEL_ENABLED=false` no registra nada), comprobado a mano contra OpenObserve con `OTEL_ENABLED=true` | A.10 | ✅ |
| NFR-011 | `src/infrastructure/observability/observability.test.ts` (JSON con `operacionId` siempre), `tests/integration/logs.test.ts` (una línea por operación confirmada con su `operacionId`) | A.10 | ✅ (en local; los logs en el panel de Vercel de staging y producción no se han inspeccionado) |
| REG-002 | los mismos que NFR-007 y `tests/integration/seed.test.ts` (ningún email real versionado) | A.10 | ✅ |
| NFR-017 | `tests/integration/seed.test.ts` (escaneo de los ficheros versionados) | A.10 | ✅ |
| OPS-003 | `scripts/seed.ts` (`seed` y `seed:reset` por entorno), `tests/integration/seed.test.ts` y `.github/workflows/seed.yml` | A.10, B.3 | parcial (ejecutado en GitHub contra staging en B.4, verde; en producción se ejecutó en B.5 desde el tag `v0.1.0`; lanzado desde `main` lo rechaza la protección del Environment `production`; el reset en producción no se ha probado) |
| OPS-001, OPS-002 | `.github/workflows/ci.yml` y `deploy.yml` (verde obligatorio; staging en push a `main`; producción en tag `v*` con aprobación) | B.3 | parcial (ejecutados en GitHub en B.4: CI completo, despliegue a staging con alias y smoke en verde; no validados con `actionlint`; el despliegue de producción por el tag `v0.1.0` con aprobación manual se ejecutó en B.5 y pasó, con dos aprobaciones: despliegue y smoke) |
| OPS-005 | `AGENTS.md` (pasos del espejo manual y comprobación con `git ls-remote`, que se aplicaron en B.4 y B.5 con GitLab y GitHub en el mismo commit) y la sección «Despliegue» del `README.md` | B.3, B.7 | ✅ |
| FR-094 | `src/infrastructure/health.test.ts` (`mailTarget`: con Resend se comprueba la API de Resend) | B.3 | ✅ |
| NFR-005 | `src/infrastructure/security-headers.test.ts` (política y cabeceras), `tests/e2e/seguridad.spec.ts` (cabeceras en HTML, API 401 y redirecciones; nonce distinto por respuesta y presente en los scripts; sin violaciones de CSP en todas las pantallas, también con el banner de impersonación). La CSP estricta se verifica con `npm run test:e2e:prod`; en `next dev` hay dos excepciones documentadas en 03.4 §3.2 | A.11 | ✅ |
| NFR-006 | `tests/integration/auth.test.ts`, `tests/e2e/auth.spec.ts` (sexta solicitud: 429). Único límite de tasa de la spec; sin límites por IP ni por usuario (decisión de JCPVN) | A.3 | ✅ |
| NFR-012 | `src/infrastructure/mailer.test.ts` (adaptador de Resend con `fetch` simulado: URL, clave, remitente, tiempo límite y errores), `config.test.ts`; la pasarela de Stripe y el almacenamiento S3 se prueban tras su interfaz con una pasarela falsa y con RustFS | A.11 | parcial (Resend y Stripe reales verificados en staging en B.4; en producción, B.5, también Resend, Stripe en modo prueba y el justificante PDF de un tributo generado y descargado por JCPVN; los adjuntos de préstamo y el límite de 4 MB siguen sin probar) |
| NFR-013 | regla de ESLint que impide importar Next, Mongo e infraestructura desde `src/domain` (`npm run lint`), `src/domain/*.test.ts` sin E/S | A.1 | ✅ |
| NFR-014 | `tests/e2e/rendimiento.spec.ts` (50 transferencias y 50 retiradas seguidas por HTTP: p95 de unos 30 ms con límite 500 ms, en desarrollo y en producción local; con una espera añadida de 600 ms el test falla) | A.11 | ✅ en local; no medido con carga concurrente |
| NFR-015 | `tests/e2e/seguridad.spec.ts` (`axe-core`, reglas WCAG 2.0 y 2.1 A y AA en todas las pantallas, también con el banner; falla si a un campo se le quita la etiqueta) | A.11 | ✅ solo con comprobación automática; sin revisión manual (aceptado por JCPVN) |
| NFR-016 | Revisión crítica de A.11 por script: 0 rutas de archivo citadas que no existan, 0 scripts de npm citados sin definir, todos los endpoints de 03.1 implementados, 0 dependencias declaradas sin instalar ni sin usar. Corregido: 03.4 describía el pipeline y los entornos remotos en presente sin que existan (nota de estado en §1) | A.11 | ✅ (revisión puntual; se repite en A.12) |
| NFR-018 | Revisión crítica de A.11: los saldos entran solo por servicios de dominio. Las inserciones directas que quedan son pruebas de esquema (`esquema.test.ts`) y una corrupción deliberada del saldo para probar el verificador (`ledger.test.ts`). El catálogo de tributos se carga en los tests con `upsertTributo`, el mismo servicio que el seed | A.11 | ✅ |
| REG-001 | `tests/integration/stripe.test.ts` (un evento con número de tarjeta, CVC y titular: solo se guardan los campos del esquema y ningún número) y `tests/integration/logs.test.ts` (ningún número de tarjeta en logs). El pago lo gestiona Stripe Checkout | A.11 | ✅ (Stripe real sin probar: A.12) |
| E2E 1–6 (KPI-03) | 1 `cuentas.spec.ts` (login, abrir cuenta, depósito con webhook firmado, transferencia, movimientos); 2 `tarjetas.spec.ts`; 3 `mandatos-tributos.spec.ts`; 4 `prestamos.spec.ts`; 5 `admin.spec.ts`; 6 `depositos.spec.ts` (retirada mayor que el saldo) y `cuentas.spec.ts` (cuenta ajena). Todos también con `npm run test:e2e:prod` | A.11 | ✅ 6 de 6 |
| Gate local (A.12) | Arranque en frío (`docker compose down -v` y `up -d --wait`); seeds dos veces sin duplicados; formato, lint y tipos; 116 unitarios, 223 de integración y 15 e2e (17 tras los ajustes de diseño) (en desarrollo 3 veces y en producción); build; recorrido a mano con navegador de F1 a F10 sobre los datos sembrados (informe en `docs/RETROSPECTIVA.md`) | A.12 | ✅ F1 a F10 verificadas; F6 contra Stripe en modo test: depósito de 25,00 € abonado una sola vez y el mismo evento real reenviado dos veces más no vuelve a abonar |
| CON-11 | `tests/e2e/seguridad.spec.ts` (todas las pantallas con el nuevo diseño: sin violaciones de CSP y sin fallos WCAG 2.1 AA, también con el banner; la barra muestra nombre y rol de la sesión, también al impersonar; portada y acceso con la landing; falla si se empeora el contraste de la paleta), todos los e2e en desarrollo y producción. Capturas revisadas por la IA y pruebas rápidas de JCPVN (2026-12-16) | A.12 | ✅ con salvedad: sin revisión visual exhaustiva ni regresión visual automática |
| Producción, a mano (B.5) | Comprobado por JCPVN el 2026-12-17 sobre `https://neobanco.jpavon-tech.com` con un usuario demo y el admin: login de ambos por correo real (FR-001), abrir cuenta (FR-010), retirada (FR-034), depósito con Stripe (FR-030, FR-031), transferencia interna (FR-022), tarjeta de débito y de crédito con compras simuladas (FR-040, FR-043, FR-044, FR-045), mandato (FR-050), pago de tributo con justificante PDF descargado (FR-061, FR-064, FR-065), solicitud de préstamo (FR-070); y como admin: listados (FR-080), aprobación del préstamo (FR-071), cargo contra el mandato (FR-053) e impersonación (FR-081). | B.5 | ✅ lo indicado. **No** se probó: aceptar el préstamo y su abono (FR-072, FR-073), adjuntos y su límite de 4 MB (FR-079), liquidar el crédito (FR-046), transferencia a IBAN externo (FR-023), y el banner, la solo lectura y la salida de la impersonación (FR-082 a FR-085) no se confirmaron una a una. Es una comprobación humana de recorrido, no un test automático. |
| OPS-004 | `docs/specs/03-specs/04-operational-spec.md` §2 y RB-01 (procedimiento: promover el despliegue anterior en Vercel) | B.6 | parcial (procedimiento documentado; **rollback sin ensayar**: solo existe un despliegue de producción, `v0.1.0`) |
