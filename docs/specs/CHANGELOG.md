# Registro de cambios de la especificación

> Cada cambio se registra aquí y requiere autorización y firma de JCPVN. La IA propone; el humano confirma.

## v0.21 — 2026-12-17 · B.8 Cierre · Firmado JCPVN 2026-12-17
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| Retrospectiva final | docs/RETROSPECTIVA.md | Título sin «del Bloque A»; en §3 y §6 se anotan, sin borrar, las líneas que el Bloque B superó; nueva §9 «Cierre» con cifras contadas, qué funciona, qué no se verificó, errores de la IA en el Bloque B y decisiones humanas. §1, §2, §4, §5 y §7 no se tocan. |
| Trazabilidad | 07-traceability-matrix.md | Sin cambios: verificada por script (75 FR, 18 NFR, 2 REG y 6 OPS en la matriz, ningún FR sin criterio); el resultado consta en la §9 de la retrospectiva. |

Sin cambios de código en este paso.

## v0.20 — 2026-12-17 · B.7 README · Firmado JCPVN 2026-12-17
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| Sección «🌐 Despliegue» | README.md | Solo se añade al final (47 líneas, ninguna borrada): URL de producción y de staging, arranque en local, cuentas demo y estado real. Los correos demo de staging y producción no se publican (decisión de JCPVN). |
| Cobertura de OPS-005 | 07-traceability-matrix.md §8 | Pasa de parcial a ✅: su criterio solo exige los pasos del espejo y `git ls-remote` en `AGENTS.md`, y ya se aplicaron en B.4 y B.5. |

Sin cambios de código en este paso.

## v0.19 — 2026-12-17 · B.6 Operación sin telemetría · Firmado JCPVN 2026-12-17
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| Consecuencias de operar sin OpenObserve | 05-adrs/ADR-007 (v0.3) | Solo logs de runtime de Vercel con retención corta (sin cifra, no verificada), sin trazas distribuidas ni paneles ni búsqueda por `operacionId`, sin alertas, diagnóstico más lento; lo verificado y lo no. |
| Rollback manual | 05-adrs/ADR-006 (v0.3) | Promover el despliegue anterior; **sin ensayar** porque solo existe un despliegue de producción. |
| Remisión a los ADR | 03-specs/04-operational-spec.md §3 | Una frase. |
| Corrección de cobertura | 07-traceability-matrix.md §8 | OPS-004 pasa a parcial (rollback sin ensayar) y NFR-011 aclara que los logs en Vercel no se han inspeccionado. |
| Incidencias de B.6 | docs/RETROSPECTIVA.md (nueva §8.6) | Qué se documentó y qué sigue sin verificar. |

Sin cambios de código en este paso.

## v0.18 — 2026-12-17 · B.5 Producción · Firmado JCPVN 2026-12-17
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| Producción y reglas operativas | 03-specs/04-operational-spec.md (§2.1) | Despliegue por el tag `v0.1.0`; el Environment `production` pide dos aprobaciones (decisión de JCPVN: documentarlo, no cambiar el pipeline); el seed de producción se lanza desde el tag. |
| Seed y aprobaciones | AGENTS.md | Comando del seed de producción con `--ref v0.1.0` y las dos aprobaciones. |
| Cobertura con lo probado en producción | 07-traceability-matrix.md §8 | FR-001, FR-030, OPS-001/002/003 y NFR-012 actualizados, y una fila «Producción, a mano» con lo que JCPVN comprobó y lo que **no**. |
| Incidencias de B.5 | docs/RETROSPECTIVA.md (nueva §8.5) | Seed rechazado por la protección del Environment, doble aprobación, qué se verificó y qué no. |

Verificado por JCPVN en el panel de Vercel: `staging-neobanco` sigue como Preview con la rama `staging` tras el despliegue de producción (comprobación visual en Domains). Sin cambios de código en este paso.

## v0.17 — 2026-12-17 · B.4 Staging y limpieza de pendientes · Firmado JCPVN 2026-12-17
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| Remoto de GitHub por HTTPS y rama `staging` | AGENTS.md (sección «Entrega») | La línea 2 del espejo pasa de SSH a HTTPS; se documenta que `staging` existe solo en GitHub como marcador para Vercel. |
| Dominio de staging en Vercel | 03-specs/04-operational-spec.md (§2.1) | Asociado a la rama `staging` (Preview); la comprobación de que `deploy --prod` no lo reasigna queda **pendiente de verificar en B.5**. |
| Fallos de B.4 y estado verificado | docs/RETROSPECTIVA.md (nueva §8) | 5 incidencias con su causa (ninguna del código de la aplicación), qué se verificó en staging (pipeline y pruebas manuales de JCPVN), qué no, y qué notas de §3 y §6 han cambiado. §1 a §7 no se tocan. |
| Cobertura con lo probado en staging | 07-traceability-matrix.md §8 | FR-001, FR-030, OPS-001/002, OPS-003 y NFR-012: se anotan las pruebas de B.4 (las manuales, atribuidas a JCPVN) y lo que sigue sin probar; ninguna fila pasa a completa sin producción. |

Sin cambios de código en este paso. `.gitignore` queda como estaba (ya ignoraba `.env`, `.env.local` y `.env.*.local`).

## v0.16 — 2026-12-16 · B.3 Espejo y pipeline CI/CD · Firmado JCPVN 2026-12-16
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| Pipeline y smoke | 03-specs/04-operational-spec.md (nueva §2.1) | Workflows de CI, deploy y seeds; `vercel.json`; smoke con solicitud del enlace mágico (decisión de JCPVN: no completa el login). |
| Healthcheck con Resend | 03-specs/01-functional-spec.md (FR-094) | Con `EMAIL_PROVIDER=resend` se comprueba el alcance de `api.resend.com:443`; antes habría dado 503 con el SMTP ficticio. |
| Cobertura | 07-traceability-matrix.md §8 | OPS-001, 002, 003, 005 como parcial (sin ejecutar en GitHub) y FR-094. |
| Espejo y pipeline | AGENTS.md | Sección «Entrega» completada con los pasos del espejo y los secretos de GitHub. |

## v0.15 — 2026-12-16 · B.2 Adaptación al entorno desplegado · Firmado JCPVN 2026-12-16
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| Esquema como paso del pipeline | 03-specs/04-operational-spec.md §1 y nueva §3.1b | Decisión de JCPVN: `npm run schema` antes del deploy en lugar de aplicarlo al arrancar. |
| Validación por entorno | 03-specs/04-operational-spec.md §3.1b, matriz NFR-008 | Valores de local rechazados fuera de local; base propia por entorno. |
| Conexión y webhook | 03-specs/04-operational-spec.md §3.1b | Pool pequeño, esperas de 5 s, runtime Node y `maxDuration` 10 s. |
| Comando `schema` | AGENTS.md | Fila nueva en la tabla de comandos. |

## v0.14 — 2026-12-16 · B.1 Preparación de servicios · Firmado JCPVN 2026-12-16
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| Guía de alta de servicios (solo local, no se versiona) | docs/despliegue/B1-preparacion-servicios.md | Guía personal de JCPVN, ignorada por git y nunca se sube al repositorio. Pasos manuales para GitHub, Atlas, R2, Resend, Stripe, Vercel y DNS de Cloudflare, con comprobaciones, tabla de variables por entorno y riesgos aceptados. |

## v0.13 — 2026-12-15 · Cierre de A.12, diseño y limpieza de pendientes · Firmado JCPVN 2026-12-16
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| Cobertura del gate local | 07-traceability-matrix.md (§8; v0.12 → v0.13), 08-validation-gate.md, README.md | Arranque en frío, seeds, tests, e2e y recorrido a mano de F1 a F10. FR-030 pasa a ✅ tras probarlo contra Stripe en modo test. |
| Diseño de la interfaz (CON-11) | 01-requirements.md (nueva CON-11), 03-specs/04-operational-spec.md (§3.3), 07-traceability-matrix.md, AGENTS.md | El PROMPT pedía la skill `frontend-design` y no se había hecho ni recogido en la spec. Se aplica y se declara que su revisión visual es humana y está pendiente. |
| Identidad de sesión, paleta y landing | 03-specs/04-operational-spec.md (§3.3), 07-traceability-matrix.md | La barra muestra quién ha iniciado sesión (nombre y rol); colores algo más vivos con el mismo contraste AA; portada con capacidades y pasos, y acceso a dos columnas con landing. 2 e2e nuevos (17). |
| Revisión visual humana | 03-specs/04-operational-spec.md (§3.3), 07-traceability-matrix.md (CON-11) | JCPVN probó la app y la aprueba (pruebas rápidas, 2026-12-16); CON-11 pasa a ✅ con la salvedad de que no hay regresión visual automática. |
| Tablas en móvil | 03-specs/04-operational-spec.md (§3.3) | Se declara como límite conocido que en pantallas estrechas se desplazan en horizontal. |
| Claves de Stripe | AGENTS.md | Fuera de local, clave restringida `rk_`; en local vale `sk_test_` ignorada por git. |
| Fallo intermitente del e2e | docs/RETROSPECTIVA.md | Cerrado como observación sin causa (1 en unas 60 ejecuciones, sin reproducir). |
| Residuos de e2e | AGENTS.md | Las ejecuciones correctas no dejan artefactos pesados; se documenta cómo liberar `test-results` y `.next-e2e` (~400 MB). Un borrado automático no aportaba nada. |
| Retrospectiva | docs/RETROSPECTIVA.md (nuevo, v0.13) | Qué se construyó, qué no está verificado, dónde se equivocó la IA y qué queda. |

## v0.12 — 2026-12-15 · Ajustes de A.11 y limpieza de pendientes · Firmado JCPVN 2026-12-15
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| Seguridad web | 03-specs/04-operational-spec.md (§3.2; v0.11 → v0.12) | Cabeceras, CSP con nonce (excepciones solo en `next dev`), cookie, único rate limit, entradas hostiles y accesibilidad automática (no sustituye la revisión manual). |
| Estado de construcción | 03-specs/04-operational-spec.md (§1) | Hoy solo existe `local`; pipeline, staging, producción y workflows son del Bloque B (NFR-016). |
| `x-request-id` | 03-specs/01-functional-spec.md (v0.11 → v0.12) | Solo se conserva si es un UUID; si no, se genera. |
| Orden de validación del depósito | 03-specs/01-functional-spec.md | Una petición inválida da 400 antes de necesitar la clave de Stripe; sin clave, solo una válida da 503. Cambio de código: la pasarela se crea de forma perezosa. |
| Cobertura de A.11 | 07-traceability-matrix.md (§8; v0.11 → v0.12), 08-validation-gate.md, README.md | NFR-005, 006, 012, 013, 014, 015, 016, 018, REG-001 y E2E 1–6. NFR-012 queda parcial; NFR-015 solo automático; NFR-014 medido en local sin carga concurrente. |
| Catálogo de tributos en los tests | 07-traceability-matrix.md (NFR-018) | Los tests lo cargan con `upsertTributo`, como el seed; ya no hay inserciones directas del catálogo. |
| NFR-015 solo automático | 03-specs/04-operational-spec.md (§3.2), 07-traceability-matrix.md | Se acepta la comprobación con `axe` sin revisión manual y así se declara. |
| Artefactos de e2e conservados | AGENTS.md | Cada ejecución guarda trazas y capturas en `test-results/<fecha>/` para poder diagnosticar fallos intermitentes. |
| `npm run test:e2e:prod` | AGENTS.md (v0.11 → v0.12) | Los e2e también contra la compilación de producción. |

## v0.11 — 2026-12-15 · Ajustes de A.10 y limpieza de pendientes · Firmado JCPVN 2026-12-15
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| Significado de `operacionId` en los logs | 01-requirements.md (NFR-011; v0.10 → v0.11) | La operación de dinero si el log trata de ella; si no, la petición o el proceso. |
| Observabilidad concreta | 03-specs/04-operational-spec.md (v0.2 → v0.11) | Qué se registra, qué se enmascara y qué trazas hay; telemetría solo con `OTEL_ENABLED=true`. |
| Seeds | 03-specs/04-operational-spec.md (§3.1) | Comandos, guardas (`--env` = `APP_ENV`; reset bloqueado en producción), datos de demo, idempotencia secuencial. |
| Cobertura por tests de A.10 | 07-traceability-matrix.md (v0.10 → v0.11), 08-validation-gate.md, README.md | §8: FR-007, 060, 092, 093, NFR-007, 010, 011, 017, REG-002 y OPS-003 (parcial: el workflow llega en B.3). |
| Cuenta destino cerrada | 02-acceptance-criteria.md (nuevo AC-FR-073-2; v0.10 → v0.11), 03-specs/01-functional-spec.md, 07-traceability-matrix.md | Aceptar con la cuenta destino cerrada da `ACCOUNT_CLOSED`, sin cambios; el préstamo sigue aprobado hasta expirar. Ya lo cubría un test de A.8. AC 87 → 88. |
| Paginación visual del panel | 03-specs/01-functional-spec.md (v0.10 → v0.11), 07-traceability-matrix.md | 10 por página y un parámetro por tabla; sustituye al tope de 100 filas. |
| e2e con entorno propio | AGENTS.md | Puerto 3100, base `neobanco_e2e` y `.next-e2e`: los e2e no se mezclan con el desarrollo ni con los seeds. |
| Node 22.9 como mínimo | package.json (`engines`), AGENTS.md | Los scripts de seeds usan `--env-file-if-exists`; el CI de B.3 usará Node 22. |
| AGENTS.md | AGENTS.md (v0.8 → v0.11) | Comandos de seeds y regla de no usar `console.log`. |

## v0.10 — 2026-12-15 · Ajustes de A.9 · Firmado JCPVN 2026-12-15
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| Mandatos activos en el panel | 01-requirements.md (FR-080; v0.9 → v0.10), 02-acceptance-criteria.md (AC-FR-080-2), 03-specs/01-functional-spec.md | Ampliación de FR-080 para poder emitir cargos (FR-053); usuarios sin DNI. |
| Reglas de la impersonación | 01-requirements.md (FR-081), 02-acceptance-criteria.md (AC-FR-081-2, 083-2, 085-2) | Solo `usuario`, una activa por admin, salir revoca en servidor, solo lectura también en el proxy y en cada servicio. AC 83 → 87. |
| Cookie con `imp` | 05-adrs/ADR-003-autenticacion-magic-link.md (v0.8 → v0.10) | Registro de auditoría abierto como condición de validez; `iat` original conservado. |
| Endpoints del admin | 03-specs/01-functional-spec.md (v0.9 → v0.10) | Listados paginados, `/mandatos`, impersonar y salir; pantalla `/admin`. |
| `acciones[]` vacío | 03-specs/02-structural-spec.md (v0.9 → v0.10) | No se registran lecturas una a una. |
| Cobertura por tests de A.9 | 07-traceability-matrix.md (v0.9 → v0.10), 08-validation-gate.md, README.md | §8: FR-080 a FR-086 y pantalla de FR-053; FR-009 pasa a ✅. |

## v0.9 — 2026-12-15 · Ajustes de A.8 · Firmado JCPVN 2026-12-15
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| Límites de la solicitud [SUPUESTO] | 01-requirements.md (FR-070; v0.7 → v0.9), 02-acceptance-criteria.md (nuevo AC-FR-070-2), 03-specs/01-functional-spec.md | Cantidad de 1 céntimo a 1.000.000 € y 1–480 meses. |
| Reglas de los adjuntos [SUPUESTO] | 01-requirements.md (FR-079), 02-acceptance-criteria.md (nuevo AC-FR-079-4), 03-specs/01-functional-spec.md | PDF/PNG/JPEG ≤ 4 MB (límite de cuerpo de Vercel), hasta 5, solo en `solicitado`; se valida la firma del archivo. |
| `documentos[]` en `solicitudPrestamo` | 03-specs/02-structural-spec.md (v0.8 → v0.9) | Referencia de cada adjunto; clave en S3 propia, no el nombre del usuario. |
| Endpoints de préstamos | 03-specs/01-functional-spec.md (v0.8 → v0.9) | Detalle con cuadro, aceptar con `Idempotency-Key`, adjuntos y descarga (solicitante o admin). |
| Cobertura por tests de A.8 | 07-traceability-matrix.md (v0.8 → v0.9), 08-validation-gate.md, README.md | §8: FR-070 a FR-079. AC 81 → 83. El listado de solicitudes del admin queda para A.9 (FR-080). |

## v0.8 — 2026-12-15 · Ajustes de A.7 y limpieza de pendientes · Firmado JCPVN 2026-12-15
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| Buzón de Mailpit vaciado al empezar los tests | AGENTS.md (mención) | Las suites de integración y e2e borran los correos locales de Mailpit al empezar; no se prueban contra correos acumulados. |
| AGENTS.md actualizado | AGENTS.md (v0.2 → v0.8) | Mapa de módulos de infraestructura, requisito de servicios reales para los tests y secreto de prueba de Stripe en el e2e; sin reescribir. |
| Logout sin revocación | 05-adrs/ADR-003-autenticacion-magic-link.md (v0.2 → v0.8) | Se declara la limitación: la cookie sin estado no se revoca en servidor. Sin cambios de código. |
| Sesión caducada | 03-specs/01-functional-spec.md | `checkout.session.expired` cierra como `fallido` el depósito pendiente (depósitos abandonados); nunca toca uno ya completado. |
| Depósito mínimo de 0,50 € | 03-specs/01-functional-spec.md | `POST /api/depositos` exige `importeCents >= 50` (límite de Stripe en EUR); las retiradas no tienen mínimo. |
| Fecha del mandato = fecha de alta | 03-specs/01-functional-spec.md (v0.7 → v0.8), 03-specs/02-structural-spec.md (v0.7 → v0.8) | La pone el sistema; la referencia es única. |
| `version` en `domiciliacion` | 03-specs/02-structural-spec.md | Contador de concurrencia que serializa cargo y cancelación (como en `cuenta` y `tarjeta`). |
| Cuerpos y comportamiento de mandatos, cargo, pagos y justificante | 03-specs/01-functional-spec.md | Entradas, `Idempotency-Key`, transacción única de cargo y pago, justificante regenerable; el admin recibe 403 en la ruta de usuario del justificante. |
| Catálogo de tributos | 03-specs/02-structural-spec.md | Lo carga el seed (A.10); la app solo lo lista. Clave del PDF `justificantes/<pagoId>.pdf`. |
| Cobertura por tests de A.7 | 07-traceability-matrix.md (v0.7 → v0.8) | §8: FR-050 a FR-055 y FR-060 a FR-065. FR-060 parcial (seed en A.10); FR-053 sin pantalla del admin hasta A.9. |

## v0.7 — 2026-12-15 · Ajustes de A.6 · Firmado JCPVN 2026-12-15
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| Nuevo FR-095 (cancelar tarjeta) | 01-requirements.md (v0.2 → v0.7), 02-acceptance-criteria.md (AC-FR-095-1/2), 03-specs/01-functional-spec.md (`POST /api/tarjetas/{id}/cancelar`), 07-traceability-matrix.md, 08-validation-gate.md, README.md | Hace posible BR-02 y el estado `activa→cancelada`; un crédito con dispuesto no se cancela. FR 74 → 75; AC 79 → 81. |
| `idempotencyKey` en `tarjetaMovimiento` | 03-specs/02-structural-spec.md (v0.4 → v0.7) | Idempotencia de la compra de tarjeta (03.1 §1); índice único (tarjeta_id, idempotencyKey). |
| `version` en `tarjeta` | 03-specs/02-structural-spec.md | Contador de concurrencia que serializa compras, liquidación y cancelación. |
| Dispuesto calculado | 03-specs/02-structural-spec.md | El dispuesto es la suma de las compras de crédito sin `movimiento_id`; no hay campo de deuda. |
| Cuerpos de tarjetas | 03-specs/01-functional-spec.md (v0.6 → v0.7) | Compras, liquidación (con `Idempotency-Key`) y cancelación. |
| Cobertura por tests de A.6 | 07-traceability-matrix.md (v0.6 → v0.7) | §8: FR-040 a FR-049 y FR-095. |

## v0.6 — 2026-12-15 · Ajustes de A.5 · Firmado JCPVN 2026-12-15
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| Código `SERVICE_UNAVAILABLE` (503) | 03-specs/01-functional-spec.md (v0.5 → v0.6) | Para un servicio no configurado (p. ej. sin `STRIPE_SECRET_KEY` en local). |
| Cuerpos de `/api/depositos` y `/api/retiradas` | 03-specs/01-functional-spec.md | Entrada, salida y que el depósito no cambia el saldo. |
| Eventos del webhook | 03-specs/01-functional-spec.md | Abona con `completed` y `async_payment_succeeded` si el pago no es `unpaid`; `async_payment_failed` marca fallido; el resto se ignora. Sigue la guía de fulfillment de Stripe. |
| F-10 y F-11 | 03-specs/03-behavioral-spec.md (v0.2 → v0.6) | Pago que no se puede abonar (cuenta cerrada, importe o moneda distintos) y caída entre el abono y la marca. |
| Cobertura por tests de A.5 | 07-traceability-matrix.md (v0.5 → v0.6) | §8: FR-030 a FR-036. FR-030 queda parcial (creación real de la sesión sin probar contra Stripe). |

## v0.5 — 2026-12-15 · Ajustes de A.4 · Firmado JCPVN 2026-12-15
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| Destino de la transferencia | 03-specs/01-functional-spec.md (v0.4 → v0.5) | `POST /api/transferencias` recibe `ibanDestino`: IBAN de NeoBanco ⇒ interna; otro IBAN ES válido ⇒ externa simulada. Se documenta el cuerpo y que la respuesta solo incluye el movimiento del origen. |
| Tamaño máximo de página | 03-specs/01-functional-spec.md | Máximo 100, marcado [SUPUESTO]. |
| Cobertura por tests de A.4 | 07-traceability-matrix.md (v0.4 → v0.5) | §8: FR-011–013, 022–028 y cierre de FR-008, FR-010, FR-014. |

## v0.4 — 2026-12-15 · Cierre de pendientes tras A.3 · Firmado JCPVN 2026-12-15
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| NFR-009 con test | 07-traceability-matrix.md (§8) | NFR-009 pasa de «sin test» a ✅ (`mongo-singleton.test.ts`). |
| FR-079: el admin ve los adjuntos | 02-acceptance-criteria.md (nuevo AC-FR-079-3), 07-traceability-matrix.md (columna AC de FR-079) | AC-FR-079-2 ya excluía al admin del 403/404; ahora hay un escenario explícito. AC 78 → 79. |
| Límite conocido del rate limit | 02-acceptance-criteria.md (AC-FR-006-1) | Se documenta que el 429 solo aparece para emails registrados. Sin cambios de código. |
| Token inválido en el enlace | 03-specs/01-functional-spec.md (v0.2 → v0.4) | `GET /api/auth/verify` redirige a `/login?error=token_invalid` cuando el token no es válido (el catálogo `TOKEN_INVALID` 400 queda para uso por API). Sin cambios de código. |
| Enlace del correo | 02-acceptance-criteria.md (AC-FR-001-1) | `/auth/verify?token=…` → `/api/auth/verify?token=…`, el endpoint que define la spec funcional. Sin cambios de código. |
| DNI opcional solo para `admin` | 03-specs/02-structural-spec.md (v0.3 → v0.4) | Resuelve el DNI del admin inicial (FR-007): el DNI es obligatorio para `usuario` y opcional para `admin`; el índice único `uq_dni` pasa a parcial. Sin variable de entorno nueva. |

## v0.3 — 2026-12-15 · Ajustes tras A.2 · Firmado JCPVN 2026-12-15
Cambios quirúrgicos autorizados por JCPVN:

| Cambio | Archivo | Detalle |
|---|---|---|
| `estado` de usuario descartado | 03-specs/02-structural-spec.md (v0.1 → v0.3) | Se quita `estado` de la colección `usuario`: ningún FR lo define ni lo usa. Si se necesita bloqueo de usuarios, será un FR nuevo. |
| Cobertura por tests | 07-traceability-matrix.md (v0.2 → v0.3) | Nueva §8 con requisitos → tests de A.1, A.2 y A.3. No se tocan las demás tablas. Marca NFR-009 como sin test. |
| Bloque de Next.js aceptado | AGENTS.md (v0.1 → v0.2) | Se versiona el bloque `nextjs-agent-rules` y `nextjs-agent-upgrade` que `next dev` añade automáticamente. Texto generado por Next, sin edición manual. |

Sin requisitos nuevos: FR 74, NFR 18, REG 2, OPS 6.

## v0.2 — 2026-12-15 · Cierre de pendientes y conflictos (E2) · Firmado JCPVN 2026-12-15
Decisiones de JCPVN, aplicadas de forma quirúrgica (solo las líneas afectadas; sin rehacer documentos):

| ID | Decisión | Archivos tocados |
|---|---|---|
| P-01 | Límite diario de débito = `limiteCents` de la tarjeta; día en UTC | 01 (FR-044), 02 (AC-FR-044-1/2), 03.1 (BR-04), 03.3 |
| P-02 | TIN: personal 8 %, coche 6 %, hipoteca 3 %; cuadro francés de cuota constante, informativo | 01 (FR-078), 02 (AC-FR-078-1/2), 03.1 (BR-11), 04-contracts |
| P-03 | Expiración del préstamo aprobado: edad ≥ 7 días, evaluada al consultar o aceptar | 01 (FR-077), 02 (AC-FR-077-1), 03.1 (BR-10), 03.3, 04-contracts |
| P-04 | Liquidación de crédito: acción explícita del usuario, cargo del dispuesto (requiere saldo) | 01 (FR-046), 02 (AC-FR-046-1/2), 03.1 (BR-12) |
| P-05 | Confirmados: 5 solicitudes/15 min (NFR-006), p95 ≤ 500 ms (NFR-014), WCAG 2.1 AA (NFR-015), SLO 99 %, REG-001/002; OPS-006 RPO/RTO fuera de alcance | 01, 02 (EARS), 03.3, 03.4 |
| P-06 | Importe de tributo libre (lo introduce el usuario) | 01 (FR-061) |
| C-01..C-04 | Confirmadas las resoluciones propuestas (C-03: staging = Preview con alias fijo) | 01 §7.1, ADR-006, ADR-007 |
| FR-079 | Adjuntos de préstamo entran en el alcance | 02 (AC-FR-079-1/2) |
| F-07 | Si falla S3, el pago se mantiene y el justificante se regenera | 01 (FR-064), 02 (AC-FR-064-2), 03.3 |
| Sesión | 7 días | 01 (FR-005), 02 (AC-FR-005-2), 03.3, ADR-003 |
| Resiliencia | Timeouts 5 s; sin circuit breaker; carga no definida (uso de demo) | 06, ADR-002 |
| Migraciones | Sin scripts; índices y `$jsonSchema` idempotentes al arrancar/seed | 03.4 |
| Zona horaria | UTC | 01 (FR-044, FR-077), 03.3 |

Archivos regenerados por script (solo celdas de estado): `07-traceability-matrix.md`. Gate actualizado en `08`.
No se añadieron requisitos nuevos: FR 74, NFR 18, REG 2, OPS 6 (sin cambios). Añadidos 11 escenarios BDD (AC 67 → 78). EARS 26.

## v0.1 — 2026-12-14 · Paquete inicial · Firmado JCPVN
