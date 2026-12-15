# AGENTS.md — NeoBanco

> **Versión:** 0.1 · **Estado:** Aprobado (fase A.1) · **Firma:** JCPVN · 2026-12-15 · v0.1 (aprobado)

Neobanco de formación (usuario/admin) construido dirigiendo a una IA. Specs aprobadas en `docs/specs/` (gate firmado v0.1). Contexto completo: `PROMPT_NeoBanco.md`.

## Comandos
| Acción | Comando |
|---|---|
| Instalar | `npm install` |
| Servicios locales | `docker compose up -d --wait` (Mongo rs0, Mailpit :8025, RustFS :9000, OpenObserve :5080) |
| Config local | `cp .env.example .env.local` y rellenar `AUTH_SECRET` (`openssl rand -base64 32`) |
| Desarrollo | `npm run dev` → http://localhost:3000 · salud: `/api/health` |
| Lint / formato / tipos | `npm run lint` · `npm run format:check` · `npm run typecheck` |
| Tests | `npm run test:unit` · `npm run test:integration` (requiere servicios) · `npm run test:e2e` |
| Build | `npm run build` |
| Seeds | pendiente (fase A.10) |

Si el puerto 27017 lo ocupa otro `mongod` del equipo: crear `.env` con `MONGO_PORT=27018` y usar ese puerto en `MONGODB_URI` de `.env.local`. Se usa Mongo 7 porque Mongo 8 no arranca con kernels Linux ≥ 6.19 (VM de Docker).

## Estructura
- `src/domain/` — reglas puras (dinero, estados). No importa Next.js, Mongo ni infraestructura (regla de ESLint).
- `src/infrastructure/` — config zod, Mongo (singleton), health, adaptadores.
- `src/app/` — Next.js 16 App Router (UI y route handlers). Protección de rutas con `proxy.ts` (antes `middleware`).
- `tests/integration`, `tests/e2e`, `tests/helpers` · `docs/specs/` — especificación.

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

## Entrega (espejo GitLab → GitHub) — se completa en B.3
`git push origin main --tags` (GitLab) y `git push github main --tags` (GitHub); comprobar con `git ls-remote origin main` y `git ls-remote github main`.
