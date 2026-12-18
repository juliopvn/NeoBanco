# AGENTS.md — NeoBanco

> **Versión:** 0.18 · **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-17 · v0.18 (aprobado)

Neobanco de formación (usuario/admin) construido dirigiendo a una IA. Specs aprobadas en `docs/specs/` (gate firmado v0.1; cambios firmados en `docs/specs/CHANGELOG.md`). Contexto completo: `PROMPT_NeoBanco.md`.

## Comandos
| Acción | Comando |
|---|---|
| Instalar | `npm install` (Node 22.9 o superior: los scripts de seeds usan `--env-file-if-exists`) |
| Servicios locales | `docker compose up -d --wait` (Mongo rs0, Mailpit :8025, RustFS :9000, OpenObserve :5080) |
| Config local | `cp .env.example .env.local` y rellenar `AUTH_SECRET` (`openssl rand -base64 32`) |
| Desarrollo | `npm run dev` → http://localhost:3000 · salud: `/api/health` |
| Lint / formato / tipos | `npm run lint` · `npm run format:check` · `npm run typecheck` |
| Tests | `npm run test:unit` · `npm run test:integration` (requiere servicios) · `npm run test:e2e` · `npm run test:e2e:prod` (los mismos e2e contra `next build` + `next start`: CSP estricta) |
| Build | `npm run build` |
| Esquema | `npm run schema -- --env=local\|staging\|production` (aplica `$jsonSchema` e índices únicos; idempotente; el deploy lo ejecuta antes de publicar) |
| Seeds | `npm run seed -- --env=local` · `npm run seed:reset -- --env=local` (el `--env` debe coincidir con `APP_ENV`; el reset está bloqueado en producción) |

Si el puerto 27017 lo ocupa otro `mongod` del equipo: crear `.env` con `MONGO_PORT=27018` y usar ese puerto en `MONGODB_URI` de `.env.local`. Se usa Mongo 7 porque Mongo 8 no arranca con kernels Linux ≥ 6.19 (VM de Docker).

## Estructura
- `src/domain/` — reglas puras (dinero, estados). No importa Next.js, Mongo ni infraestructura (regla de ESLint).
- `src/infrastructure/` — config zod, Mongo (singleton), esquema e índices, libro contable (`ledger.ts`: `postOperation` y `applyOperation`), auth y sesión, cuentas, transferencias, tarjetas, mandatos, tributos y justificantes, depósitos Stripe, adaptadores (correo, S3, Stripe), observabilidad (`observability/`: logger JSON con `operacionId` y enmascarado; todo log pasa por ahí, nunca `console.log`), seeds y health. Todo movimiento de dinero pasa por el libro.
- `src/app/` — Next.js 16 App Router (UI y route handlers). Estilos en `src/app/globals.css` (sin atributos `style`: lo impide la CSP) y componentes compartidos en `ui.tsx`. Protección de rutas con `proxy.ts` (antes `middleware`).
- `tests/integration`, `tests/e2e`, `tests/helpers` · `docs/specs/` — especificación. Los tests de integración y e2e usan Mongo rs0, Mailpit (cuyo buzón vacían al empezar) y RustFS reales (`docker compose up -d --wait`); el e2e arranca su propio servidor (puerto 3100, base `neobanco_e2e`, compilación en `.next-e2e`) y no toca `npm run dev` ni la base `neobanco`; cada ejecución guarda trazas y capturas de sus fallos en `test-results/<fecha>/` (no se sobrescriben; una ejecución correcta solo deja un marcador `.last-run.json` de 45 bytes). Para liberar espacio: `rm -rf test-results .next-e2e` (esta última es la caché de compilación de los e2e, unos 400 MB, y se regenera); fija un `STRIPE_WEBHOOK_SECRET` de prueba en `playwright.config.ts` y firma los eventos con el SDK (sin llamar a Stripe).

## Reglas no negociables
- Dinero en enteros de céntimos (`z.number().int()`), nunca coma flotante.
- Todo movimiento de dinero: transacción de Mongo + clave de idempotencia; nunca cuentas en negativo.
- Los tests prueban lo que puede romperse; un test que pasa a la primera se rompe a propósito. Nunca siembran saldos saltándose el dominio.
- La documentación no miente: lo pendiente se escribe como pendiente.
- No crear `README.md` (existe); solo se actualiza en B.7. Nada se despliega sin tests en verde.
- No inventar funcionalidad fuera de F1–F10.
- La IA desarrolla; **la validación, confirmación, firma y versionado son humanos**. Cada archivo de spec lleva versión y firma JCPVN; un cambio = nueva versión + autorización.

## Convenciones
TypeScript estricto · zod en todo borde de entrada · commits convencionales (`feat:`, `fix:`, `docs:`, `test:`, `chore:`) · sin secretos ni datos personales en el repo (van en variables de entorno).

## Definición de "hecho" de una fase
Tests en verde, specs y trazabilidad actualizadas, resumen honesto y parada para revisión.

## Añadir una variable de entorno
1) `.env.example` 2) `src/infrastructure/config.ts` (esquema; un test exige coincidencia 1:1) 3) GitHub Secrets/Environments 4) Vercel.

**Claves de Stripe:** en local vale una `sk_test_` de pruebas en `.env.local` (ignorado por git; los e2e fuerzan `STRIPE_SECRET_KEY` vacío). Fuera de local se usa una clave **restringida** `rk_` con permiso de escritura solo en Checkout Sessions, nunca una `sk_`; la guía de Stripe lo recomienda. El secreto del webhook (`whsec_`) no se escribe en logs ni en el repo.

## Entrega (espejo GitLab → GitHub) y CI/CD
El repositorio de entrega vive en GitLab (`origin`); el CI/CD corre en GitHub Actions (no hay `.gitlab-ci.yml`). Espejo manual:
1. [PERSONA] Repo vacío en GitHub (mismo nombre, sin README): `juliopvn/NeoBanco`.
2. Una sola vez: `git remote add github https://github.com/juliopvn/NeoBanco.git` (HTTPS; el usuario escribe sus credenciales, la IA no las maneja).
3. En cada entrega: `git push origin main --tags` (GitLab) y `git push github main --tags` (GitHub).
4. Opcional, en un solo comando: `git remote set-url --add --push origin <url-gitlab>` y `git remote set-url --add --push origin <url-github>`.
5. Comprobar que apuntan al mismo commit: `git ls-remote origin main` y `git ls-remote github main`.

La rama `staging` existe **solo en GitHub** y es un marcador: Vercel exige que la rama de un dominio de Preview exista en el repositorio conectado, y `staging-neobanco.jpavon-tech.com` está asociado a ella. No se construye nada por Git (`deploymentEnabled: false`), no dispara workflows, no se sube a GitLab y no debe borrarse.

Pipeline: `.github/workflows/ci.yml` (PR y reutilizado), `deploy.yml` (push a `main` → staging con alias; tag `v*` → producción con aprobación manual en el Environment `production` (dos aprobaciones: despliegue y smoke); el tag debe estar en `main`) y `seed.yml` (manual por entorno; el de producción se lanza desde el tag con `--ref v0.1.0`, porque el Environment `production` rechaza `main`). Secretos de GitHub: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` y `SMOKE_EMAIL`; las variables de la app están solo en Vercel y los jobs las traen con `vercel env pull`. Smoke: `node scripts/smoke.mjs <url>`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
