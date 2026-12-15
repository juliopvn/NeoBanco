# 03.4 — Especificación operativa

> **Versión:** 0.2 · **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-15 · v0.2 (aprobado)

## 1. Entornos
| Entorno | Datos | Integraciones |
|---|---|---|
| local | seed local | Mailpit, RustFS, OpenObserve, Stripe CLI |
| staging | seed staging, emails demo desde `DEMO_EMAIL_TEMPLATE` | Resend, R2, Stripe test, Atlas `neobanco_staging` |
| production | admin + demo + tributos | Resend, R2, Stripe test, Atlas `neobanco_prod` |

## 2. Pipeline (GitHub Actions)
```mermaid
flowchart LR
 I[install]-->L[lint+typecheck]-->U[unit]-->G[integration]-->E[e2e]-->B[build]-->S[deploy staging]-->SS[smoke]-->|tag v*, aprobación|P[deploy prod]-->PS[smoke]
```
Reglas: ningún despliegue sin verde (OPS-001); `git.deploymentEnabled=false` en `vercel.json`; prod con Environment `production` y aprobación manual; seeds por `workflow_dispatch`; rollback re-promoviendo el despliegue anterior (OPS-004). Migraciones: sin scripts de migración; índices y `$jsonSchema` se aplican de forma idempotente al arrancar/seed (E2).

## 3. Observabilidad
Local: trazas y logs OTel en OpenObserve. Todos los entornos: logs JSON a stdout con `operacionId`, enmascarando DNI, tarjeta y tokens. Health: `/api/health`.

## 4. Alertas y runbooks
Fuera de local no hay alertas automáticas (P B.6). Detección manual:
| ID | Condición | Detección | Runbook |
|---|---|---|---|
| AL-01 | Smoke test falla en pipeline | GitHub Actions | RB-01 |
| AL-02 | Webhook Stripe con errores | revisión manual de logs Vercel | RB-02 |
### Runbooks
- **RB-01 Smoke fallido:** 1) abrir logs de Vercel; 2) comprobar variables del entorno; 3) si no se resuelve, promover el despliegue anterior. *No* ejecutar `seed:reset` en producción.
- **RB-02 Webhook:** 1) revisar entregas en el panel de Stripe; 2) verificar `STRIPE_WEBHOOK_SECRET` del entorno; 3) reenviar el evento (la idempotencia lo protege).

## 5. Pendientes operativos
RPO/RTO y backups: no definidos (OPS-006, E2). Ventanas de despliegue: no aplican (sin jobs críticos).
