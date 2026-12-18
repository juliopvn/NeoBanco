# 03.4 — Especificación operativa

> **Versión:** 0.19 · **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-17 · v0.19 (aprobado)

## 1. Entornos
> **Estado de construcción (v0.12):** hoy solo existe el entorno `local`. El pipeline, `staging`, `production` y los workflows de esta especificación se construyen en el Bloque B (B.3 a B.6): no hay todavía `.github/`, ni `vercel.json`, ni ningún workflow. Lo que sigue describe el diseño, no algo ya desplegado.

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
Reglas: ningún despliegue sin verde (OPS-001); `git.deploymentEnabled=false` en `vercel.json`; prod con Environment `production` y aprobación manual; seeds por `workflow_dispatch`; rollback re-promoviendo el despliegue anterior (OPS-004). Migraciones: sin scripts de migración; índices y `$jsonSchema` se aplican de forma idempotente con `npm run schema -- --env=…`, que el pipeline ejecuta antes de publicar (v0.15), y también al sembrar (E2).

### 2.1 Implementación (B.3, v0.16)
- **Archivos:** `.github/workflows/ci.yml` (lint, formato, tipos, unitarios; integración y e2e con `docker compose` como en local; build; trazas de e2e como artefacto al fallar), `deploy.yml` (llama a `ci.yml`; push a `main` → staging; tag `v*` → producción) y `seed.yml` (manual por entorno); `vercel.json` con `git.deploymentEnabled=false` y región `iad1` (la de Atlas); `scripts/smoke.mjs`.
- **e2e en CI:** corre `npm run test:e2e:prod` (CSP estricta y la compilación que se despliega), no el servidor de desarrollo.
- **Variables:** no se duplican en GitHub. Los jobs hacen `vercel pull`/`vercel env pull` con las variables de Preview (staging) o Production; en GitHub solo hay `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` y `SMOKE_EMAIL`.
- **Orden del deploy:** esquema e índices (`npm run schema`) → `vercel build` → `vercel deploy --prebuilt` → alias de staging (`staging-neobanco.jpavon-tech.com`) → smoke. En producción, además, el tag debe apuntar a un commit de `main` y el Environment `production` exige aprobación.
- **Dominio de staging en Vercel:** `staging-neobanco.jpavon-tech.com` está asociado a la rama `staging` (Preview), que existe solo en GitHub como marcador. Sin esa asociación Vercel lo trata como dominio de producción y, según su documentación, un `deploy --prod` podría reasignarlo. El pipeline sigue fijando el alias con `vercel alias set`. **Verificado en B.5 por JCPVN (2026-12-17):** tras el primer despliegue de producción, el panel de Vercel (Domains) sigue mostrando `staging-neobanco` como Preview con la rama `staging`. No se comprobó por terminal qué despliegue sirve exactamente.
- **Producción (B.5):** el tag `v0.1.0` desplegó `neobanco.jpavon-tech.com` por el pipeline con CI, esquema, build y smoke en verde. El Environment `production` pide aprobación **dos veces** (job de despliegue y job de smoke, porque ambos lo declaran); es el comportamiento actual y se acepta. Solo admite tags `v*`: el seed de producción se lanza **desde el tag** (`gh workflow run seed.yml --ref v0.1.0 -f entorno=production -f accion=seed`); desde `main` GitHub lo rechaza antes de ejecutar nada.
- **Smoke:** `/api/health` sano, `/login` con CSP y, con `SMOKE_EMAIL`, que solicitar el enlace mágico responde 202. **No completa el login:** el CI no lee el buzón; lo valida una persona en B.4 y B.5.
- **Healthcheck con Resend:** la comprobación de correo apunta a `api.resend.com:443` (alcance, no valida la clave); con SMTP sigue siendo `SMTP_HOST:SMTP_PORT`.
- **Sin ejecutar:** los workflows no se han validado con `actionlint` ni ejecutado en GitHub; su primera ejecución real es B.4.

## 3. Observabilidad
Local: trazas y logs OTel en OpenObserve (solo con `OTEL_ENABLED=true`; si no, no se registra ni se exporta nada). Todos los entornos: logs JSON a stdout con `operacionId`, enmascarando DNI, email, número de tarjeta y tokens (v0.11). Health: `/api/health`. En staging y producción solo hay logs de runtime de Vercel, sin trazas ni paneles ni alertas; consecuencias en ADR-006 y ADR-007.
- **Qué se escribe:** una línea «operación registrada» por cada operación de dinero confirmada (tras el commit; las repeticiones y los rechazos no la generan) con `operacionId`, `tipo`, `importeCents` y número de patas. Los errores no controlados registran solo el nombre del error.
- **Enmascarado:** las claves `dni`, `email`, `token`, `tokenHash`, `authorization`, `cookie`, `password`, `secret`, `apiKey`, `numeroTarjeta`, `pan` y `stripe-signature` se tapan siempre; en los textos se sustituyen DNI, emails, números de 13–19 dígitos y cadenas base64url de 40 o más caracteres. Se conservan los UUID, los ids de Stripe (`cs_`, `pi_`, `evt_`) y el IBAN.
- **Trazas:** las peticiones llevan `operacionId` como atributo del span; `ledger.postOperation` y `stripe.webhook` tienen span propio.

## 3.1 Seeds (A.10, FR-007, FR-092, FR-093, OPS-003)
- **Comandos:** `npm run seed -- --env=local|staging|production` y `npm run seed:reset -- --env=local|staging`. El `--env` pedido debe coincidir con `APP_ENV` (si no, no hace nada). `seed:reset` con `APP_ENV=production` aborta sin borrar nada.
- **Datos (iguales en los tres entornos):** el admin (`ADMIN_EMAIL`, sin DNI), 4 usuarios demo (`DEMO_EMAIL_TEMPLATE` con `{n}` = 1..4; DNI sintéticos `9000000n` + `A`), el catálogo de 4 tributos municipales, 6 cuentas (una cerrada) con historial de ingresos, transferencias y retiradas repartido en 60 días, tarjetas de débito y crédito con compras (y una liquidación), mandatos activos y uno cancelado con cargos, 2 pagos de tributo con justificante y 7 préstamos que cubren los cinco estados (uno con documento adjunto).
- **Cómo se crean:** solo con los servicios de dominio (ledger, tarjetas, mandatos, tributos, préstamos): ningún saldo se escribe a mano. Es idempotente al repetirlo, no al lanzar dos ejecuciones a la vez (el workflow manual lanza una).
- **Privacidad:** ningún email real va en el código, los seeds ni los documentos; salen de variables de entorno.

## 3.1b Entorno desplegado (B.2, v0.15)
- **Validación por `APP_ENV`:** fuera de local la configuración exige `EMAIL_PROVIDER=resend`, `APP_URL` y `S3_ENDPOINT` en https, `MONGODB_URI` `mongodb+srv://`, `STRIPE_SECRET_KEY` restringida `rk_`, `STRIPE_WEBHOOK_SECRET` `whsec_` y la base propia del entorno (`neobanco_staging` o `neobanco_prod`, nunca la del otro). Un valor de local en un entorno desplegado impide arrancar.
- **Conexión a Atlas:** cliente único por instancia con `maxPoolSize` 5, `maxIdleTimeMS` 30 s y esperas de 5 s (`06-resilience`).
- **Webhook de Stripe:** runtime Node, cuerpo crudo (`req.text()`) para la firma y `maxDuration` 10 s.
- **Esquema:** `npm run schema -- --env=staging|production` (solo `ensureSchema`, idempotente, sin datos); el entorno pedido debe coincidir con `APP_ENV`.
- **[SUPUESTO] pendiente de B.3:** el workflow de deploy ejecutará el paso de esquema antes de publicar.

## 3.2 Seguridad web (A.11, NFR-005, NFR-015)
- **Cabeceras en toda respuesta** (HTML, API, redirecciones y errores 401/403), puestas por `proxy.ts`: `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (cámara, micrófono, geolocalización, pago y USB desactivados), `Cross-Origin-Opener-Policy: same-origin` y, fuera de `APP_ENV=local`, `Strict-Transport-Security`.
- **CSP con nonce por petición:** `default-src 'self'`; `script-src 'self' 'nonce-…' 'strict-dynamic'`; `style-src 'self' 'nonce-…'`; `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, `connect-src 'self'`, `img-src 'self' data:`. Sin `unsafe-inline` ni `unsafe-eval` en producción. Fuera de local añade `upgrade-insecure-requests`.
- **Excepciones solo en desarrollo** (`next dev`): `script-src` admite `'unsafe-eval'` (HMR) y `style-src` admite `'unsafe-inline'`, porque Next inyecta `<style>` sin nonce. La CSP estricta se verifica con `npm run test:e2e:prod` (compilación de producción). Los componentes no usan atributos `style`: los estilos están en `src/app/globals.css`.
- **Cookie de sesión:** `httpOnly`, `SameSite=Lax`, 7 días y `Secure` fuera de local (FR-005).
- **Rate limit:** solo el del magic link (NFR-006: 5 por 15 min y email). No hay límites por IP ni por usuario: requerirían un almacén de contadores que no está en el modelo (decisión de JCPVN, A.11).
- **Entradas hostiles:** todos los endpoints responden con un 4xx con `code` (nunca 5xx ni detalles internos) ante cuerpos que no son JSON, tipos erróneos, decimales, negativos, números y cadenas enormes, campos extra e ids mal formados; los de cuerpo obligatorio responden `400 VALIDATION_ERROR`.
- **Accesibilidad (NFR-015):** `axe-core` comprueba las reglas WCAG 2.0 A/AA y 2.1 A/AA en todas las pantallas, también con el banner de impersonación. **Es una comprobación automática y es la única que hay:** no se ha hecho revisión manual (teclado, lector de pantalla, contraste en todos los estados). JCPVN lo acepta así (A.11); cualquier fallo que `axe` no detecte puede existir.

## 3.3 Diseño de la interfaz (CON-11, v0.13)
- **Hecho con la skill `frontend-design`.** Idea: la libreta de ahorro y el papel de seguridad de los billetes. Firma visual única: un guilloché (entramado de líneas finas) hecho solo con CSS en la cabecera de cuenta, la tarjeta, la portada y la marca; el resto es sobrio.
- **Sistema:** paleta de seis colores nombrados, Bricolage Grotesque (títulos), Instrument Sans (texto) y JetBrains Mono (IBAN), todo autoalojado con `@fontsource-variable/*` para cumplir `font-src 'self'`. Estilos en `src/app/globals.css`, sin atributos `style` (CSP). Componentes compartidos: `src/app/ui.tsx` (`Estado`, `Money`), `app-header.tsx` y `app-nav.tsx`.
- **Navegación:** barra superior con la sección activa (`aria-current`), «Saltar al contenido» y cierre de sesión (no durante una impersonación).
- **Quién ha iniciado sesión:** la barra muestra «Sesión iniciada como» con el nombre y el rol (Usuario o Administrador) y las iniciales en un avatar. Durante una impersonación muestra el nombre del usuario visto y «Vista de solo lectura». No se muestran el email ni el DNI.
- **Portada y acceso:** la portada (sin sesión) presenta qué se puede hacer, solo lo que existe en F1 a F10, y cómo se entra en tres pasos reales. El acceso es una pantalla de dos columnas: a la izquierda la landing con un resumen de capacidades y la nota de que los pagos son en modo de prueba; a la derecha el formulario de enlace mágico.
- **Límite conocido en móvil:** en pantallas estrechas (menos de 44 rem) las tablas anchas se desplazan en horizontal; no hay una vista de tarjetas. La spec no exige una vista móvil específica.
- **Paleta (ajuste de v0.13):** mismos seis colores con tonos algo más vivos; todos los pares de texto cumplen contraste AA (el peor, 4,59:1).
- **Verificación:** los e2e (desarrollo y producción), `axe` (WCAG 2.1 AA, incluido el contraste de la paleta; falla si se empeora a propósito) y la CSP estricta con las fuentes propias. **La calidad visual la revisó JCPVN con pruebas rápidas de la app (2026-12-16), además de las capturas de la IA.** No hay revisión visual exhaustiva ni pruebas automáticas de regresión visual.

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
