# PROMPT — NeoBanco: contexto completo para especificar, construir y desplegar

> **Cómo usar este fichero.** Pásalo entero a tu agente de IA junto con `IDEAS.md`,
> `IDEAS2.md` y `README.md`. La primera instrucción es ejecutar la skill
> **`spec-sdd`** con este contexto. Ninguna línea de código se escribe hasta que el
> paquete de especificación esté generado, revisado y con el *gate* aprobado.
>Cada archivo creado de esta spec se trabajara de manera versionada, firmada **JCPVN** cada cambio debe de ser resgistrado y autorizado (firmado).
> Las marcas **[SUPUESTO]** son decisiones de diseño por defecto que la entrevista de
> `spec-sdd` puede cambiar. Las decisiones de despliegue ya están confirmadas por el usuario
> (sección 7).
> Las marcas **[PERSONA]** son pasos que hace el humano (cuentas, claves, DNS), no el agente.
> La IA funciona para eldesarrollo pero la validacion humana es la que confirma.
> Cada requisito debe ser verificable: si no se puede testear, reescríbelo.
> No inventes funcionalidad que no te he pedido
> Haz preguntas en dado caso de haber ambiguedades en el proyect y sugiere opciones recomendadas para que el humano tome la desicion.

---

## 0. Rol, reglas de trabajo y orden obligatorio

Eres un agente de ingeniería que construye **NeoBanco**, la web de un neobanco, a partir de
`IDEAS.md` (requisitos base), `IDEAS2.md` (cambios posteriores) y `README.md` (criterios de
calidad y entrega). Trabajas en español (código, identificadores y commits ).

**Orden obligatorio:**

1. **Ejecuta la skill `spec-sdd`** usando este PROMPT como contexto. Antes de generar nada,
   entrevista al usuario con las preguntas de desambiguación de la sección 4. Sus respuestas
   definen el diseño entero: no las inventes.
2. Genera el paquete SDD completo (sección 5) y para en el **gate**. Espera la aprobación del
   usuario.
3. Implementa el **Bloque A — Local** fase a fase. Al terminar cada fase, ejecuta sus tests,
   resume qué hiciste y qué quedó pendiente, y **espera revisión** antes de la siguiente.
4. Solo cuando el *gate local* (A.12) esté en verde, implementa el **Bloque B — Staging y
   Producción**.

**Reglas que no se negocian:**

- **IDEAS2.md se integra desde el principio**, no como parche posterior (tarjetas débito y
  crédito con movimientos visibles, cuenta asociada al mandato y al pago de tributos,
  validación de préstamos por admin, impersonación del admin).
- **Dinero en enteros de céntimos** (`amountCents: number` entero, validado con zod como
  `z.number().int()`), nunca coma flotante. Moneda única EUR [SUPUESTO].
- **El dinero cuadra:** el saldo de cada cuenta es exactamente la suma de sus movimientos.
  Toda operación que mueve dinero es **atómica** (transacción de MongoDB) e **idempotente**
  (clave de idempotencia). Ninguna vía deja una cuenta en negativo.
- **Los tests prueban lo que puede romperse**, no el camino feliz. Un test que pasa a la
  primera se rompe a propósito para comprobar que falla. Los tests **nunca** siembran saldos
  saltándose la lógica de negocio ni llaman a endpoints que no existen.
- **La documentación no miente.** Nada se documenta en presente si no está construido y
  verificado. Lo pendiente se escribe como pendiente.
- **Nada se despliega sin pasar los tests.**
- **No crees `README.md`**: ya existe. Solo lo **actualizas** al final (fase B.7) con las URLs
  públicas y cómo arrancar en local. No borres su contenido original.
- Verifica en la documentación oficial actual cualquier API que pueda haber cambiado
  (Next.js 16, Stripe, Vercel, Resend, R2, Atlas) en vez de confiar en tu memoria.
- No inventes dependencias: si una librería se usa, está en `package.json` e instalada.

---

## 1. Producto

Web de un neobanco con dos roles: **usuario** y **admin** (proyecto formativo, alcance acotado). Funcionalidad limitada a:

| # | Funcionalidad | Notas de IDEAS / IDEAS2 |
|---|---|---|
| F1 | Abrir y cerrar cuentas | IBAN, estado abierta/cerrada |
| F2 | Transferencias | No se puede transferir más del saldo |
| F3 | Tarjetas asociadas a una cuenta | Débito y crédito; límite; movimientos visibles en ambas |
| F4 | Mandatos de domiciliación | Se ve a qué cuenta está asociado |
| F5 | Pago de tributos | Se ve con qué cuenta se pagó |
| F6 | Depósitos con tarjeta vía Stripe | Abono por webhook, idempotente |
| F7 | Retirada de fondos | No se puede retirar más del saldo |
| F8 | Préstamos: solicitar, validar (admin), aceptar (usuario) | Flujo de estados, abono al aceptar |
| F9 | Impersonación del admin | Ver las cuentas de cualquier usuario |
| F10 | Autenticación con magic link | Email por Mailpit (local) / Resend (desplegado) |

---

## 2. Arquitectura y stack

| Pieza | Local | Staging / Producción |
|---|---|---|
| Framework | Next.js 16 (App Router, TypeScript estricto) | Vercel |
| Base de datos | MongoDB en Docker como **replica set de un nodo** (necesario para transacciones) | MongoDB Atlas |
| Acceso a datos | Driver nativo `mongodb` + validación con **zod** (sin ODM) | igual |
| Email | Mailpit (SMTP) | Resend |
| Almacenamiento de objetos | RustFS (API S3) | Cloudflare R2 (API S3) |
| Telemetría | OpenObserve en Docker (OpenTelemetry) | **Desactivada** (`OTEL_ENABLED=false`); logs de Vercel. Ver B.6 |
| Pagos | Stripe modo test + Stripe CLI para reenviar webhooks | Stripe **modo test** en ambos entornos (proyecto de formación) |
| DNS | — | Cloudflare (`jpavon-tech.com`) |
| Código fuente | — | GitLab (`gitlab.codecrypto.academy`, entrega) con **espejo manual en GitHub** |
| CI/CD | — | **GitHub Actions** sobre el espejo de GitHub |
| Tests | Vitest (unit, integración), Playwright (e2e) [SUPUESTO] | se ejecutan en CI |
| Diseño UI | skill `frontend-design` o equivalente | — |

Principios de arquitectura a respetar en el diseño:

- **Una sola abstracción por servicio externo** (`EmailSender`, `ObjectStorage`,
  `PaymentProvider`, `Telemetry`) con implementación elegida por variables de entorno. Así
  Mailpit→Resend y RustFS→R2 son un cambio de configuración, no de código.
- **Capa de dominio pura** (reglas de dinero, estados, validaciones) separada de Next.js y de
  Mongo, para poder probarla con tests unitarios.
- **Configuración validada con zod al arrancar**: si falta una variable, la app no arranca y
  dice cuál.
- Conexión a Mongo **reutilizada entre invocaciones** (patrón singleton apto para serverless).
- Verificar en la documentación de Next.js 16 el mecanismo actual de interceptación de
  peticiones (en v16 `middleware` pasó a llamarse `proxy`) antes de implementar la protección
  de rutas.

---

## 3. Modelo de datos de partida

Todas las entidades tienen `_id`, **auditoría** (`createdAt`, `createdBy`, `updatedAt`,
`updatedBy`) e **integridad referencial** comprobada en la capa de servicio (Mongo no la
impone) y cubierta por tests.

| Entidad (IDEAS) | Campos de partida | Ampliación propuesta [SUPUESTO, confirmar en spec-sdd] |
|---|---|---|
| usuario | dni, nombre, role (`admin`/`usuario`) | email (único, para magic link), estado |
| cuenta | usuario_id, iban, saldo, fecha, estado (abierta/cerrada) | `saldoCents` como proyección del libro; `version` para concurrencia |
| movimiento | fecha, cuenta_id, importe, concepto, ifCargo | `importeCents`, `tipo` (transferencia, deposito, retirada, tarjeta, domiciliacion, tributo, prestamo), `operacionId` (agrupa cargo y abono), `idempotencyKey` única, `saldoPosteriorCents` |
| tarjeta | cuenta_id, numeroTarjeta, limite | `tipo` (debito/credito), `limiteCents`, número enmascarado (solo últimos 4 visibles), estado |
| tarjetaMovimiento | tarjeta_id, importe, concepto | `importeCents`, fecha, `movimiento_id` cuando afecta a la cuenta |
| domiciliacion | cuenta_id, referenciaMandato, empresa, fecha | estado (activa/cancelada); la cuenta visible en la UI (IDEAS2) |
| tributo | emisora, ayto | catálogo de tributos pagables |
| pagoTributo | emisora, referencia, importe, fecha | **`cuenta_id`** (IDEAS2), `tributo_id`, `movimiento_id` |
| solicitudPrestamo | fecha, cantidad, meses, tipo | `usuario_id`, `cuenta_id` destino, `cantidadCents`, `estado`, `validadoPor`, `motivoRechazo`, fechas de cada transición |
| (nueva) auditoriaImpersonacion | — | admin_id, usuario_id, inicio, fin, acciones realizadas |
| (nueva) depositoStripe | — | `paymentIntentId`/`sessionId` único, estado, `movimiento_id` |
| (nueva) magicLinkToken / sesión | — | token con hash, caducidad, un solo uso |

Validaciones de IDEAS: no retirar más del saldo, no transferir más del saldo, no gastar con
la tarjeta más del límite.

---

## 4. Preguntas de desambiguación para la entrevista de `spec-sdd`

Pregunta estas al usuario **antes** de escribir requisitos. Propón una respuesta por defecto
en cada una para que pueda contestar rápido.

**Dinero y libro contable**
1. ¿El saldo es una proyección guardada en la cuenta y actualizada en la misma transacción que
   el movimiento, o se calcula siempre sumando movimientos? (Por defecto: proyección + test de
   invariante `saldo == Σ movimientos`.)
2. ¿Se permite descubierto en algún caso? (Por defecto: nunca.)
3. ¿Qué estrategia contra la concurrencia? (Por defecto: transacción + actualización
   condicional `saldoCents >= importe`.)

**Cuentas y transferencias**
4. ¿Transferencias solo entre cuentas de NeoBanco, o también a IBAN externos simulados?
   (Por defecto: internas reales; externas como cargo con destino simulado.)
5. ¿Cómo se generan los IBAN? (Por defecto: formato ES con dígitos de control válidos.)
6. ¿Se puede cerrar una cuenta con saldo, tarjetas o mandatos activos? (Por defecto: no.)

**Tarjetas (IDEAS2)**
7. ¿Diferencia entre débito y crédito? (Por defecto: débito carga en la cuenta al instante y
   el límite es diario; crédito acumula hasta el límite y se liquida contra la cuenta.)
8. ¿Cómo se generan "gastos" con tarjeta en una demo sin comercio real? (Por defecto:
   simulador de compra en la UI y en los seeds.)

**Domiciliaciones y tributos**
9. ¿Qué es un tributo en este banco? (Por defecto: catálogo de impuestos municipales,
   emisora + ayuntamiento, que el usuario paga con referencia e importe.)
10. ¿Un mandato genera cargos? (Por defecto: el admin o un job simulado emite un cargo contra
    el mandato activo.)

**Depósitos y retiradas**
11. ¿Stripe Checkout o Payment Element? (Por defecto: Checkout, abono solo por webhook firmado
    e idempotente.)
12. ¿Destino de las retiradas? (Por defecto: simulado, solo cargo en cuenta.)

**Préstamos (IDEAS2)**
13. Estados del préstamo. (Por defecto: `solicitado → aprobado | rechazado` por admin;
    `aprobado → aceptado | expirado` por usuario; al aceptar se abona en la cuenta.)
14. ¿Interés y cuotas? (Por defecto: TIN fijo por tipo, cuadro de amortización solo
    informativo, sin cobro de cuotas en esta versión.)
15. ¿Qué es el campo `tipo`? (Por defecto: personal, coche, hipoteca simplificada.)

**Admin e impersonación (IDEAS2)**
16. ¿La impersonación es de solo lectura? (Por defecto: sí.)
17. ¿Se audita y se muestra un aviso visible? (Por defecto: sí, banner permanente y registro
    en `auditoriaImpersonacion`.)
18. ¿Cómo se crea el primer admin? (Por defecto: seed con email desde variable de entorno.)

**Almacenamiento**
19. ¿Qué se guarda en S3/R2? (Por defecto: justificantes PDF de operaciones y documentos
    adjuntos a la solicitud de préstamo.)

**Seeds y entornos**
20. ¿Qué datos lleva cada entorno? (Ver fase A.10.)

---

## 5. Paquete SDD esperado (salida de `spec-sdd`)

Guárdalo en `docs/specs/` (o la estructura que la skill defina) e incluye:

- **Requisitos** funcionales y no funcionales numerados (formato FR-DOM-nnn de la sección 1, más
  seguridad, rendimiento, observabilidad, accesibilidad).
- **Criterios de aceptación** en BDD (Given/When/Then) y EARS, incluidos los casos de rotura
  del README:
  - si falla el abono de una transferencia, se revierte el cargo;
  - dos retiradas simultáneas sobre el mismo saldo no pueden pasar ambas;
  - el mismo webhook de Stripe entregado tres veces abona una sola vez;
  - ninguna vía deja una cuenta en negativo;
  - el gasto con tarjeta no supera el límite;
  - un usuario no ve ni opera cuentas ajenas; el admin impersonado no puede mover dinero.
- **Specs por módulo** y **contratos TypeScript** (tipos de dominio, esquemas zod,
  firmas de servicios y de rutas/server actions).
- **ADRs** como mínimo para: libro contable y saldo; transacciones e idempotencia;
  autenticación magic link y sesiones; abstracción de servicios externos; estrategia de
  tests; despliegue (GitLab → espejo GitHub → GitHub Actions → Vercel + Atlas + R2 + Resend); telemetría desactivada fuera de local.
- **Resiliencia en YAML**: reintentos, timeouts, idempotencia y degradación para Stripe,
  email, storage, telemetría y Mongo.
- **Matriz de trazabilidad** requisito → criterio → spec → test.
- **Plan de tests E2E** (ver A.11).
- **Gate**: lista de comprobación que el usuario aprueba antes de pasar al Bloque A.

---

## 6. Artefactos de proyecto a planificar

### 6.1 `AGENTS.md` (crear en la raíz en la fase A.1)

Instrucciones para cualquier agente que trabaje en el repo. Debe contener, de forma breve y
verificable:

- Qué es el proyecto y dónde están las specs (`docs/specs/`).
- Comandos exactos: instalar, levantar servicios (`docker compose up -d`), dev, lint,
  typecheck, tests unit/integración/e2e, seeds, build.
- Estructura de carpetas y dónde va cada cosa (dominio, infraestructura, UI, tests).
- Reglas no negociables de la sección 0 (céntimos, transacciones, idempotencia, tests que
  fallan, docs que no mienten, no crear README).
- Convenciones: TypeScript estricto, zod en todo borde de entrada, commits convencionales,
  nada de secretos en el repo.
- Definición de "hecho" de una fase: tests en verde, specs actualizadas, trazabilidad
  actualizada.
- Cómo añadir una variable de entorno (env.example + esquema zod + GitHub Secrets + Vercel).
- Flujo de entrega: push a GitLab (`gitlab.codecrypto.academy`) y espejo manual a GitHub (pasos de B.3).
- Datos personales: ningún email ni dato real en el repo; van en variables de entorno.

### 6.2 `.env.example` (crear en la fase A.1, ampliar en cada fase)

Una sola plantilla, agrupada y comentada, con valores locales por defecto y el equivalente
desplegado en comentario. Nunca valores secretos reales. Variables previstas:

```dotenv
# --- App ---
APP_ENV=local                 # local | staging | production
APP_URL=http://localhost:3000 # staging: https://<subdominio-staging>  prod: https://<subdominio-prod>
AUTH_SECRET=                  # cadena aleatoria larga para firmar sesiones
MAGIC_LINK_TTL_MINUTES=15
ADMIN_EMAIL=admin@example.com   # email del admin inicial; el real va SOLO en variables de entorno, nunca en el repo
DEMO_EMAIL_TEMPLATE=demo+{n}@example.com   # emails de usuarios demo; {n} = 1..N (alias "+" de un buzón real)

# --- MongoDB ---
MONGODB_URI=mongodb://localhost:27017/?replicaSet=rs0   # Atlas: mongodb+srv://...
MONGODB_DB=neobanco                                     # neobanco_staging | neobanco_prod

# --- Email ---
EMAIL_PROVIDER=smtp           # smtp (Mailpit) | resend
EMAIL_FROM="NeoBanco <no-reply@neobanco.local>"   # desplegado: "NeoBanco <no-reply@mail.jpavon-tech.com>"
SMTP_HOST=localhost
SMTP_PORT=1025
RESEND_API_KEY=

# --- Object storage (S3 compatible) ---
S3_ENDPOINT=http://localhost:9000   # R2: https://<ACCOUNT_ID>.r2.cloudflarestorage.com
S3_REGION=us-east-1                 # R2: auto
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
S3_BUCKET=neobanco
S3_FORCE_PATH_STYLE=true

# --- Stripe ---
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...     # local: lo imprime `stripe listen`
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...

# --- Telemetría (OpenTelemetry -> OpenObserve) ---
OTEL_ENABLED=true              # staging y producción: false (ver B.6)
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:5080/api/default
OTEL_EXPORTER_OTLP_HEADERS=Authorization=Basic <base64 user:pass>
OTEL_SERVICE_NAME=neobanco
```

El esquema zod de configuración debe coincidir 1:1 con este fichero, y un test lo comprueba.

---

# BLOQUE A — LOCAL (la app funciona al 100 % en local)

Cada fase termina con: tests de la fase en verde, trazabilidad actualizada, resumen honesto
de lo hecho y lo pendiente, y parada para revisión.

### A.0 Especificación (`spec-sdd`) — sin código
Entrevista (sección 4), paquete SDD (sección 5), gate aprobado.

### A.1 Andamiaje e infraestructura local
- Proyecto Next.js 16 con TypeScript estricto, ESLint, Prettier, Vitest y Playwright.
- `docker-compose.yml` con: **MongoDB replica set de un nodo** (con healthcheck que inicializa
  `rs0`), **Mailpit** (SMTP 1025, UI 8025), **RustFS** (S3 9000) con creación del bucket,
  **OpenObserve** (5080) y, opcionalmente, **Stripe CLI** reenviando webhooks.
- `.env.example`, esquema zod de configuración, `AGENTS.md`.
- Scripts `npm run` para todo lo listado en AGENTS.md.
- **Criterio:** `docker compose up -d && npm run dev` arranca con la app vacía; healthcheck de
  la app comprueba Mongo, SMTP, S3.

### A.2 Núcleo de dominio y persistencia
- Tipos de dominio, esquemas zod, utilidades de dinero en céntimos.
- Colecciones, índices (únicos: iban, email, dni, idempotencyKey, paymentIntentId) y
  validación `$jsonSchema` en Mongo.
- **Servicio de libro contable** (`postOperation`): único punto que crea movimientos y
  actualiza saldos, dentro de una transacción, con clave de idempotencia.
- Auditoría e integridad referencial en la capa de servicio.
- **Tests:** invariante saldo = Σ movimientos; concurrencia (N cargos simultáneos sobre el
  mismo saldo); idempotencia; rollback si falla una pata.

### A.3 Autenticación y autorización
- Magic link: solicitud, email por Mailpit, token hasheado de un solo uso con caducidad,
  sesión segura (cookie httpOnly, SameSite).
- Roles `usuario`/`admin`, protección de rutas y de cada server action/route handler.
- **Tests:** token caducado/reutilizado rechazado; usuario no accede a recursos ajenos.

### A.4 Cuentas y transferencias (F1, F2)
- Abrir, listar, ver detalle con movimientos paginados, cerrar con reglas.
- Transferencias atómicas con cargo y abono vinculados por `operacionId`.
- **Tests:** saldo insuficiente; cuenta cerrada; misma cuenta origen/destino; fallo del abono
  revierte el cargo; doble envío con misma clave.

### A.5 Depósitos con Stripe y retiradas (F6, F7)
- Depósito con Stripe Checkout; el abono ocurre **solo** en el webhook verificado por firma,
  idempotente por id de evento/pago.
- Retirada con validación de saldo.
- **Tests:** webhook repetido 3 veces abona una vez; firma inválida rechazada; retiradas
  concurrentes.

### A.6 Tarjetas y movimientos de tarjeta (F3, IDEAS2)
- Alta de tarjeta débito/crédito asociada a cuenta, número enmascarado, límite.
- Simulador de compras; movimientos visibles para ambos tipos; liquidación de crédito según
  lo decidido en spec.
- **Tests:** superar límite rechazado; débito sin saldo rechazado; liquidación cuadra.

### A.7 Domiciliaciones y tributos (F4, F5, IDEAS2)
- Mandatos con cuenta asociada visible; cancelación; cargo contra mandato.
- Catálogo de tributos y pago indicando la cuenta, con justificante PDF en S3.
- **Tests:** cargo sobre mandato cancelado rechazado; pago sin saldo rechazado; justificante
  accesible solo por su dueño.

### A.8 Préstamos (F8, IDEAS2)
- Usuario solicita; admin aprueba/rechaza con motivo; usuario acepta; abono atómico.
- Documentos adjuntos en S3 (si se confirma).
- **Tests:** transiciones de estado inválidas rechazadas; aceptar dos veces abona una vez;
  usuario no puede aprobarse a sí mismo.

### A.9 Panel admin e impersonación (F9, IDEAS2)
- Listado de usuarios, cuentas y préstamos pendientes.
- Impersonación con banner visible, auditada, de solo lectura (si se confirma), y salida
  explícita.
- **Tests:** usuario normal no puede impersonar; acciones de dinero bloqueadas en
  impersonación; registro de auditoría creado.

### A.10 Observabilidad y seeds
- OpenTelemetry: trazas y logs por operación con `operacionId`, sin datos sensibles (DNI,
  número de tarjeta, tokens). Visibles en OpenObserve local.
- **Seeds** (`npm run seed -- --env=<entorno>`), idempotentes y **creados usando los servicios
  de dominio** (nunca insertando saldos a mano):
  - `local`: admin, 3–5 usuarios demo, cuentas con historial de movimientos, tarjetas débito y
    crédito con compras, mandatos, catálogo de tributos y pagos, préstamos en cada estado.
  - `staging`: igual que local, con emails de demo controlados.
  - `production`: admin + usuarios demo con datos (para el vídeo demo) + catálogo de tributos.
  - El admin se toma de `ADMIN_EMAIL` y los usuarios demo de `DEMO_EMAIL_TEMPLATE`, para que
    puedan recibir de verdad el magic link en staging y producción. **Ningún email real se
    escribe en el código, los seeds ni la documentación del repo.**
  - Comando `seed:reset` bloqueado si `APP_ENV=production`.

### A.11 Tests E2E y endurecimiento
- Playwright contra la app con los servicios de docker compose. El magic link se obtiene de la
  **API de Mailpit**; el depósito usa Stripe test (o webhook firmado de prueba).
- Recorridos E2E mínimos:
  1. Login por magic link → abrir cuenta → depósito → transferencia → ver movimientos.
  2. Alta de tarjeta débito y crédito → compras → ver movimientos de ambas → límite superado.
  3. Mandato con cuenta visible → cargo; pago de tributo con cuenta visible → justificante.
  4. Solicitud de préstamo → admin aprueba → usuario acepta → abono.
  5. Admin impersona → ve cuentas → no puede mover dinero → sale; auditoría registrada.
  6. Retirada mayor que el saldo rechazada; cuenta ajena inaccesible.
- Revisión de seguridad: cabeceras, CSP real, rate limit del magic link, validación zod en
  todo borde.
- **Revisión crítica**: busca tests que no prueban nada, docs que prometen lo que no existe,
  dependencias no instaladas. Rompe a propósito cada invariante y confirma que un test falla.

### A.12 Gate local
Todo en verde y verificado con un `docker compose down -v && up` limpio:
`lint`, `typecheck`, unit, integración, e2e, seeds, build de producción, cada F1..F10
demostrable a mano. Retrospectiva honesta en `docs/RETROSPECTIVA.md`. **Para y espera
aprobación antes del Bloque B.**

---

# BLOQUE B — STAGING Y PRODUCCIÓN

Dos entornos desplegados, aislados en datos, claves y almacenamiento.

| | Staging | Producción |
|---|---|---|
| Rama / disparador | push a `main` en GitHub → despliegue automático tras tests | tag `v*` → job con aprobación manual (GitHub Environment `production`) |
| URL | `staging-neobanco.jpavon-tech.com` | `neobanco.jpavon-tech.com` |
| Vercel | un solo proyecto: despliegue *Preview* con alias fijo al dominio de staging y variables de *Preview* [SUPUESTO] | despliegue *Production* con variables de *Production* |
| MongoDB Atlas | cluster M0 compartido, base `neobanco_staging`, usuario propio | mismo cluster M0, base `neobanco_prod`, usuario propio |
| Resend | `no-reply@mail.jpavon-tech.com` | `no-reply@mail.jpavon-tech.com` |
| Cloudflare R2 | bucket `neobanco-staging` | bucket `neobanco-prod` |
| Stripe | modo test, webhook a `/api/stripe/webhook` de staging | modo test, webhook propio |
| Telemetría | desactivada, logs de Vercel | desactivada, logs de Vercel |

### B.1 Preparación de servicios [PERSONA, con guía del agente]
El agente redacta una lista paso a paso; la persona la ejecuta y guarda los secretos en las
variables protegidas de CI y de Vercel:
- Atlas (un cluster M0, ya existente): dos bases y un usuario por entorno con permisos solo
  sobre su base. Límites del M0 a tener en cuenta: 512 MB y conexiones limitadas (reutilizar
  la conexión es obligatorio). Red: acceso de red compatible con Vercel (Vercel no tiene IP
  fija en planes básicos: `0.0.0.0/0` con usuario de mínimo privilegio, documentado como
  riesgo aceptado). Confirmar que el cluster admite transacciones (los replica sets de Atlas lo
  hacen).
- Resend: dominio `mail.jpavon-tech.com` verificado (registros DNS en Cloudflare), API key por entorno.
- R2: buckets, token S3 con permisos solo sobre su bucket, CORS si el navegador sube directo.
- Stripe: claves y endpoint de webhook por entorno.
- Vercel: proyecto importado desde el repo de GitHub, token de despliegue, variables de
  *Preview* (staging) y *Production*. Auto-deploy de Git desactivado (`git.deploymentEnabled`
  a `false` en `vercel.json`) para que **solo despliegue el pipeline tras pasar los tests**.
- GitHub: repo espejo, *secrets* `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, y
  *Environments* `staging` y `production` (este con aprobación manual).
- Cloudflare DNS: registro `CNAME` de cada subdominio hacia Vercel, **sin proxy (nube gris)**
  para que Vercel emita el certificado.

### B.2 Adaptación al entorno desplegado
- Implementaciones `resend` y `r2` de las abstracciones ya existentes (solo configuración y
  adaptador; ningún cambio en dominio).
- Conexión a Atlas apta para serverless; tiempos de función compatibles con Vercel.
- Webhook de Stripe con cuerpo crudo para verificar la firma en el runtime de Vercel.
- Validación zod de configuración por `APP_ENV`.

### B.3 Espejo GitLab → GitHub y pipeline CI/CD (GitHub Actions)

**Flujo de código.** El repositorio de entrega vive en `gitlab.codecrypto.academy`. Como ese
GitLab no se integra de forma nativa con Vercel, el código se **replica manualmente** a un
repositorio de GitHub, y es allí donde corre el CI/CD. No se crea `.gitlab-ci.yml`.

Pasos del espejo manual (documentarlos en `AGENTS.md` y en la sección de despliegue del README):
1. [PERSONA] Crear un repo vacío en GitHub (mismo nombre, sin README).
2. Añadir el remoto una vez: `git remote add github git@github.com:<usuario>/<repo>.git`.
3. En cada entrega: `git push origin main --tags` (GitLab) y `git push github main --tags`
   (GitHub).
4. Opcional, para hacerlo en un solo comando: añadir las dos URLs como destinos de push de
   `origin` con `git remote set-url --add --push origin <url-gitlab>` y
   `git remote set-url --add --push origin <url-github>`.
5. Comprobar que ambos remotos apuntan al mismo commit: `git ls-remote origin main` y
   `git ls-remote github main`.

**Pipeline** (`.github/workflows/ci.yml` y `deploy.yml`):
1. `install` con caché de dependencias
2. `lint` + `typecheck`
3. `test:unit`
4. `test:integration` con MongoDB replica set como servicio
5. `test:e2e` con Mongo, Mailpit y RustFS como servicios, Playwright y artefactos (traces,
   capturas) al fallar
6. `build`
7. `deploy:staging` en push a `main`: `vercel pull/build/deploy --prebuilt` y
   `vercel alias` a `staging-neobanco.jpavon-tech.com`
8. `smoke:staging` (healthcheck + login por magic link contra la URL pública)
9. `deploy:production` en tag `v*`, en el Environment `production` con **aprobación manual**,
   solo si todo lo anterior pasa: `vercel deploy --prebuilt --prod`
10. `smoke:production`

Reglas: ningún despliegue sin tests verdes; secretos solo en GitHub Secrets/Environments y
en Vercel; seeds como workflow manual (`workflow_dispatch`) por entorno.

### B.4 Despliegue a staging
Primer despliegue, seed de staging, smoke tests, recorridos E2E críticos contra la URL
pública. **Documenta cada fallo que no ocurría en local y su causa** (es parte del
aprendizaje que pide el README).

### B.5 Despliegue a producción
Release por tag, job manual, seed de producción, smoke tests, verificación de webhook de
Stripe y de envío real de magic link por Resend.

### B.6 Observabilidad y operación (telemetría desactivada fuera de local)

Decisión del usuario: OpenObserve solo existe en local; en staging y producción
`OTEL_ENABLED=false`. El código de telemetría se construye igual (el adaptador sigue ahí) y
activarlo en el futuro es solo configuración. **Impacto en el alcance, que debe quedar escrito
con honestidad en el ADR de despliegue y en el README:**
- El requisito de arquitectura "telemetría con OpenObserve" se cumple y se demuestra **en
  local** (trazas y logs visibles en el panel), no en los entornos desplegados.
- En staging y producción solo hay **logs de runtime de Vercel** (retención corta en el plan
  gratuito, sin trazas distribuidas, sin paneles ni búsquedas por `operacionId` entre
  peticiones).
- No hay alertas automáticas: los fallos de webhook o errores 5xx se detectan con los smoke
  tests del pipeline y revisando los logs de Vercel a mano.
- Diagnosticar fallos que solo ocurren en el entorno real es más lento; por eso los logs
  estructurados (JSON con `operacionId`) se escriben a `stdout` siempre, aunque OTEL esté
  apagado.
- Rollback: volver a promover el despliegue anterior en Vercel.

### B.7 Actualizar el `README.md` existente
Sin borrar el contenido original, añade una sección **"🌐 Despliegue"** con: URL de
producción, URL de staging, cómo arrancar en local (`docker compose up -d`, `npm run seed`,
`npm run dev`), cuentas demo si existen, y estado real de lo que funciona y lo que no.

### B.8 Cierre
Retrospectiva final actualizada, trazabilidad completa, guion del vídeo demo que recorre
F1..F10 en producción.

---

## 7. Decisiones de despliegue confirmadas por el usuario

1. **CI/CD:** GitHub Actions. El código se entrega en `gitlab.codecrypto.academy` y se replica
   a mano a GitHub (pasos en B.3).
2. **Subdominios:** producción `neobanco.jpavon-tech.com`, staging
   `staging-neobanco.jpavon-tech.com`, DNS en Cloudflare.
3. **Stripe:** modo test en staging y en producción, por ser un proyecto de formación.
4. **Telemetría:** solo en local; desactivada en staging y producción (impacto en B.6).
5. **MongoDB Atlas:** un solo cluster M0 con dos bases, `neobanco_staging` y `neobanco_prod`.
6. **Email:** Resend con el dominio `mail.jpavon-tech.com`.
7. **Seeds de producción:** admin + usuarios demo con datos, para el vídeo.
8. **Admin inicial:** el email principal del usuario, configurado **solo** en la variable
   `ADMIN_EMAIL` de cada entorno (GitHub/Vercel y `.env.local`). No aparece en el repo.
