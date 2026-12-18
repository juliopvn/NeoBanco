# Retrospectiva de NeoBanco (A.0 a B.8)

> **Versión:** 0.21 · **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-17 · v0.21 (aprobado)
> Escrita por la IA con los datos del repositorio. Lo que no se ha verificado se dice como tal.
> Las secciones 1 a 7 describen el estado al cerrar A.12; las líneas que el Bloque B superó llevan una nota con su remisión. §8 recoge el Bloque B y §9 el cierre.

## 1. Qué hay construido

NeoBanco local, con F1 a F10 funcionando sobre Mongo (réplica `rs0`), Mailpit, RustFS y OpenObserve levantados con Docker Compose.

| F | Capacidad | Dónde se prueba |
|---|---|---|
| F1 | Abrir y cerrar cuentas (IBAN, abierta/cerrada) | `cuentas.test.ts`, `cuentas.spec.ts` |
| F2 | Transferencias internas y externas simuladas | `ledger.test.ts`, `cuentas.test.ts`, `cuentas.spec.ts` |
| F3 | Tarjetas de débito y crédito, límite, movimientos | `tarjetas.test.ts`, `tarjetas.spec.ts` |
| F4 | Mandatos de domiciliación con su cuenta visible | `mandatos-tributos.test.ts`, `.spec.ts` |
| F5 | Pago de tributos con su cuenta y justificante PDF | `mandatos-tributos.test.ts`, `.spec.ts` |
| F6 | Depósitos por Stripe Checkout, abono por webhook idempotente | `stripe.test.ts`, `depositos.spec.ts` (con webhook firmado y pasarela falsa) |
| F7 | Retiradas | `cuentas.test.ts`, `depositos.spec.ts` |
| F8 | Préstamos: solicitar, validar (admin), aceptar, adjuntos | `prestamos.test.ts`, `prestamos.spec.ts` |
| F9 | Impersonación del admin, solo lectura, auditada | `admin.test.ts`, `admin.spec.ts` |
| F10 | Magic link por Mailpit | `auth.test.ts`, `auth.spec.ts` |

Cifras a cierre de A.11 y A.12 (contadas, no estimadas): 116 tests unitarios, 223 de integración y 17 e2e (15 al cierre de A.12 y 2 añadidos con los ajustes de diseño) (los mismos 15 también contra `next build` + `next start`); unas 6 960 líneas de código de aplicación y unas 6 880 de tests; 124 commits en la rama, de ellos 96 de documentación firmada; spec en la v0.12.

## 2. Verificado en A.12 con un arranque en frío

`docker compose down -v` y `up -d --wait`, sobre volúmenes vacíos: seeds (dos veces, sin duplicados), formato, lint, tipos, unitarios, integración, e2e en desarrollo (3 veces seguidas), e2e en producción y build. Todo en verde. Después, un recorrido a mano con un navegador real sobre los datos sembrados: F1 a F10 se comportan como describe la spec.

**F6 contra Stripe en modo test:** con una clave `sk_test_` en `.env.local` y `stripe listen` reenviando a `localhost`, un depósito de 25,00 € creó una sesión real de Checkout, se pagó con la tarjeta de prueba 4242 en la página de Stripe y volvió a la cuenta con el saldo +25,00 €. El mismo evento real, reenviado dos veces con `stripe events resend`, devolvió 200 las dos veces y no cambió el saldo (1 depósito completado, 1 movimiento).

## 3. Lo que NO está verificado

- **Stripe en producción y un webhook desplegado.** F6 se probó contra Stripe en **modo test** con el webhook reenviado por Stripe CLI a `localhost` (ver §2); no se ha probado un endpoint de webhook en una URL pública ni con claves de producción. La clave usada en local es una `sk_test_` completa, no la clave restringida `rk_` que recomienda la guía de Stripe. *(Actualizado en §8.4 y §8.5: webhook probado en staging y en producción en modo prueba; sin claves reales y la clave local sigue siendo `sk_test_`.)*
- **Resend, Cloudflare R2, Atlas y Vercel:** nada de esto existe todavía (Bloque B). El adaptador de Resend se prueba con `fetch` simulado. *(Superado: existen y se verificaron en staging y producción; ver §8.2 y §8.5.)*
- **Accesibilidad:** solo `axe` automático; no hay revisión manual (decisión de JCPVN).
- **Diseño visual:** aplicado con la skill `frontend-design`; JCPVN lo probó (pruebas rápidas) y lo aprueba. No hay revisión visual exhaustiva ni pruebas de regresión visual.
- **Latencia:** p95 de unos 30 ms con peticiones seguidas; no se midió con carga concurrente ni hay perfil de carga definido.
- **Límite de adjuntos de 4 MB en Vercel:** no se ha podido probar sin despliegue. *(Sigue sin probarse tras el despliegue; ver §8.3 y §8.5.)*
- **Dos ejecuciones simultáneas del seed** no están soportadas (documentado).

## 4. Dónde se equivocó la IA (y cómo se encontró)

Cada fila es algo que estuvo mal y se descubrió al revisar, no en el primer intento.

| Qué | Cómo se detectó | Lección |
|---|---|---|
| Un test de aserciones sobre el libro pasaba aunque el bloqueo de la tarjeta no escribía nada (`$set` idéntico) | Mutación a propósito: la carrera dejaba una tarjeta cancelada con deuda | Un `$set` con el mismo valor no genera conflicto de escritura; hay que usar `$inc` |
| El test hostil de entradas inválidas pasaba sin ejercitar la validación del cuerpo | Al mutar la validación, el test no fallaba: la petición moría antes por faltar `Idempotency-Key` | Un test que pasa a la primera hay que romperlo a propósito |
| Tests que buscaban números largos en JSON daban falsos positivos con UUID | Fallos esporádicos de un test | Los datos aleatorios en los tests de «no hay números de tarjeta» necesitan filtrar UUID |
| `POST /api/depositos` daba 503 con cualquier cuerpo | Test de entradas hostiles | Validar antes de pedir configuración externa |
| El adaptador de Resend no tenía test pero la matriz lo daba por cubierto | Revisión crítica de A.11 | La trazabilidad puede afirmar cobertura que no existe |
| La spec operativa describía pipeline y entornos remotos en presente sin que existan | Revisión crítica de A.11 | «La documentación no miente»: lo no construido se marca |
| Un e2e se rompió al paginar el panel (la fila ya no estaba en la primera página) | Fallo en la ejecución completa, no al ejecutarlo solo | Los e2e en paralelo comparten datos |
| Un `role=status` ambiguo con el indicador «Compiling…» de Next en desarrollo | Fallo intermitente reproducido tras muchas ejecuciones | Los localizadores deben filtrar por texto |
| Mi propio recorrido manual daba «OK» a F6 sin comprobar nada | Lo vi al revisarlo antes de reportar; F6 se verificó después de verdad contra Stripe | Un resultado en verde puesto a mano no demuestra nada |
| El diseño visual (skill `frontend-design`) pedido en el PROMPT no se hizo: se entregó una interfaz de campos simples, y el humano lo detectó al probarla | Lo señaló JCPVN al correr la app | Una restricción del PROMPT que no pasa a la spec ni a una fase no se cumple sola |
| El e2e de depósitos pasó a crear sesiones reales en Stripe en cuanto `.env.local` tuvo una clave | Falló el 503 esperado sin clave al probar el diseño | Los e2e deben aislar sus variables de entorno de las del desarrollador |
| Mi script de pruebas agotó el límite del magic link (5 por 15 min) con un mismo usuario | El login se quedó sin «enlace enviado» | El límite funciona; los scripts de prueba deben repartir usuarios |

## 5. Decisiones que tomó el humano y la IA no habría tomado sola

Saldo como proyección con invariante; débito inmediato y crédito acumulado; transferencias externas solo simuladas; cuenta cerrada no cierra con saldo, tarjetas ni mandatos activos; impersonación de solo lectura; DNI opcional solo para el admin; sin estado de usuario; límites de préstamo y de adjuntos como supuestos firmados; CSP estricta con nonce; un único rate limit; accesibilidad solo automática; claves de Stripe restringidas (`rk_`).

## 6. Pendientes que quedan

- **Stripe:** cerrado en modo test (§2). Falta un webhook en una URL pública y las claves de cada entorno (Bloque B), y sustituir la clave local por una restringida `rk_`. *(Superado: ver §8.2 y §8.5.)*
- **Fallo intermitente del recorrido 1:** cerrado como observación sin causa: 1 fallo en unas 60 ejecuciones (cifra estimada, no contada una a una), sin reproducir. Si reaparece, las trazas y capturas de `test-results/<fecha>/` permiten diagnosticarlo; no se añaden reintentos automáticos.
- **Bloque B:** GitLab → GitHub → Vercel, Resend, R2, Atlas, workflow manual de seeds (OPS-003 sigue parcial), Node 22 en el CI y README (B.7). *(Hecho en B.1 a B.7; ver §8. OPS-003 y OPS-005 quedaron cubiertos en la matriz.)*
- **Fusión a `main`:** sin hacer, y sin push a ningún remoto. *(Superado: `main` está fusionada y subida a GitLab y GitHub; ver §8.4.)*

## 7. Para quien repita el ejercicio

1. Pedir mutaciones, no solo tests en verde: los fallos más caros se vieron al romper cosas a propósito.
2. Revisar siempre una cifra citada en la documentación con un script (rutas, scripts, endpoints, dependencias).
3. Separar la base de los e2e de la de desarrollo desde el principio.
4. Marcar en la spec lo que es diseño y lo que está construido desde la fase A.0.

## 8. Bloque B (B.1 a B.4): staging

Añadida en la v0.17. Las secciones 1 a 7 describen el estado al cerrar A.12 y no se reescriben; esta sección dice qué cambió desde entonces y qué fallos aparecieron al desplegar.

### 8.1 Fallos de B.4 y su causa

Ninguno era un fallo del código de la aplicación: ocurrieron porque lo local y lo desplegado no tenían la misma configuración.

| # | Qué falló | Causa | Arreglo | Cómo se detectó |
| --- | --- | --- | --- | --- |
| 1 | `e2e` en GitHub Actions | El job copiaba solo `AUTH_SECRET` a `.env.local`; el servidor de e2e arrancaba sin el resto de variables. En local `.env.local` estaba completo. | `cbf24cd`: el CI parte de `.env.example` y ajusta `AUTH_SECRET` y `OTEL_ENABLED`. | El primer run del CI. |
| 2 | `deploy staging`, paso del esquema | `DEMO_EMAIL_TEMPLATE` en Vercel Preview no contenía `{n}`. Error de configuración manual. | Corregir la variable en Preview y Production; relanzar solo el job fallido. | La validación de `config.ts` paró el paso **antes de tocar Atlas**. |
| 3 | `smoke staging` | El secreto `SMOKE_EMAIL` no tenía formato de correo y el endpoint respondió 400 (`z.email()`). Error de configuración manual. | Guardar de nuevo el secreto con un correo válido; relanzar solo el smoke. | El propio smoke, tras pasar el healthcheck y la CSP. |
| 4 | Dominio de staging tratado como producción | `staging-neobanco.jpavon-tech.com` se añadió con `vercel domains add` y Vercel lo marcó como dominio de Production; según su documentación, un `deploy --prod` podría reasignarlo. | Rama marcador `staging` creada solo en GitHub y dominio asociado a ella por la API de Vercel. El primer intento por API falló porque la rama no existía. | Una captura de pantalla de JCPVN. |
| 5 | `neobanco.jpavon-tech.com` y `neo-banco-livid.vercel.app` devuelven 500 | Existe un despliegue de Production de 21 horas creado por Vercel al importar el repositorio, anterior a nuestro pipeline. Hipótesis, no comprobada con sus logs: se construyó sin las variables de entorno. | Ninguno todavía: lo sustituirá el primer despliegue de B.5. | Una petición a `/api/health` y `vercel ls` (solo lectura). |

Otras incidencias: el acceso por SSH a GitHub falló (`Host key verification failed`) y se cambió el remoto a HTTPS; un token temporal de Vercel se pegó por error en la conversación (el valor no consta en ningún archivo) y se pidió revocarlo, sin confirmación de que se hiciera. Se descartó un cambio de `.gitignore` por redundante.

### 8.2 Qué se verificó en staging

- **Por el pipeline:** CI completo, esquema en Atlas, build, deploy, alias, healthcheck con Mongo, Resend y R2 alcanzables desde Vercel, `/login` con CSP y solicitud del enlace mágico (202).
- **Por JCPVN a mano (2026-12-17):** workflow Seeds en verde, login como admin y como usuario demo con el correo real recibido por Resend, y un depósito con Stripe en modo test abonado por el webhook en la URL pública.

### 8.3 Qué sigue sin verificarse

- Subida de justificantes y adjuntos a R2 desde Vercel y el límite de 4 MB.
- Transferencias, tarjetas, mandatos, tributos y préstamos sobre el despliegue real: probados en local, no recorridos en staging.
- Que `deploy --prod` respete el dominio de staging (B.5).
- Stripe con claves de producción y su endpoint de webhook (B.5).

### 8.4 Qué cambia respecto a las secciones anteriores

- §3, «Resend, Cloudflare R2, Atlas y Vercel: nada de esto existe todavía»: ya existen y están verificados en staging según §8.2. No hay nada en producción.
- §3, «Stripe… un webhook desplegado»: probado en staging con claves de prueba (§8.2); sigue sin probarse en producción.
- §6, «Fusión a `main`… sin push»: `main` está fusionada y subida a GitLab y a GitHub.

### 8.5 B.5: producción

- **Desplegado:** el tag `v0.1.0` (sobre `a07825e`) pasó CI, esquema en `neobanco_prod`, build, despliegue y smoke. `neobanco.jpavon-tech.com` dejó de dar 500: el despliegue nuevo sustituyó al que creó Vercel al importar el repositorio (incidencia 5 de §8.1).
- **Dos fricciones del pipeline, sin cambiarlo:** (1) el Environment `production` pide **dos aprobaciones**, una por el job de despliegue y otra por el de smoke, porque ambos lo declaran; JCPVN decidió documentarlo y no tocar un pipeline ya probado en producción. (2) El primer intento de Seeds de producción lo rechazó GitHub: el Environment solo admite tags `v*` y el workflow se lanzó desde `main`. La protección funcionó como estaba configurada; se lanzó de nuevo desde el tag y pasó. No hubo ningún efecto sobre la base.
- **Verificado por JCPVN a mano (2026-12-17)**, con un usuario demo y el admin: ver la matriz (§8, fila «Producción, a mano»). El Stripe de producción usa el sandbox en **modo prueba**: no se han usado claves reales.
- **Sigue sin verificarse:** adjuntos de préstamo y su límite de 4 MB en Vercel; aceptar el préstamo y su abono; liquidar el crédito; transferencia a IBAN externo; el banner, la solo lectura y la salida de la impersonación no se comprobaron una a una; `seed:reset` en producción.
- **Verificado por JCPVN en el panel de Vercel (2026-12-17):** tras el despliegue de producción, `staging-neobanco.jpavon-tech.com` sigue como Preview con la rama `staging` (§8.3). Es una comprobación visual en Domains; no se consultó por terminal qué despliegue sirve.

### 8.6 B.6: operación sin telemetría

- **Documentado, sin código nuevo:** ADR-007 y ADR-006 enumeran las consecuencias de operar sin OpenObserve fuera de local (solo logs de runtime de Vercel, sin trazas ni paneles ni alertas, diagnóstico más lento, rollback manual).
- **Corrección de la propia matriz:** OPS-004 (rollback) figuraba como cubierto sin que se hubiera ensayado nunca; ahora consta como parcial.
- **Sin verificar:** el rollback, y que los logs JSON con `operacionId` se vean y estén enmascarados en el panel de Vercel; NFR-011 está probado en local.

## 9. Cierre

- **Qué se entrega:** el repositorio de evaluación en GitLab y su espejo en GitHub, con los dos `main` en el mismo commit; staging (`https://staging-neobanco.jpavon-tech.com`) y producción (`https://neobanco.jpavon-tech.com`) desplegados por el pipeline, producción desde el tag `v0.1.0`; una especificación versionada, firmada por JCPVN en 20 versiones (v0.1 a v0.20) y un README con la sección de despliegue.
- **Cifras, contadas el 2026-12-17:** 126 tests unitarios, 223 de integración y 17 e2e, todos en verde en el CI de GitHub. La matriz de trazabilidad se comprobó con un script: 75 FR, 18 NFR, 2 REG y 6 OPS están en ella, ningún FR carece de criterio de aceptación y OPS-006 consta como no definido y fuera de alcance.
- **Qué funciona:** F1 a F10 con tests automáticos en local, y un recorrido manual del autor en producción (cuentas, depósito con Stripe, transferencia, tarjetas, mandato, tributo con PDF, préstamo y panel de administración). El detalle está en §8.2 y §8.5 y en la matriz.
- **Qué no está verificado:** lo listado en §3, §8.3, §8.5 y §8.6, entre ello los adjuntos de préstamo y su límite de 4 MB en Vercel, aceptar un préstamo y su abono, el rollback, los logs en el panel de Vercel y la accesibilidad más allá de `axe`.
- **Qué no existe fuera de local:** la telemetría, los paneles y las alertas automáticas (ADR-007).
- **Dónde se equivocó la IA en el Bloque B:** dio por cubierto OPS-004 (rollback) sin ensayarlo, y se corrigió en la v0.19; el job de e2e del CI no recibía el `.env.local` completo, y se corrigió tras el primer run; y los mensajes de los commits de los ADR dicen «v0.19» cuando los archivos llevan su versión v0.3. Los fallos de configuración (`DEMO_EMAIL_TEMPLATE`, `SMOKE_EMAIL`) los puso la persona al cargar los valores a mano, y la validación del propio código los detuvo.
- **Qué decidió el humano y la IA no habría decidido sola:** firmar cada versión; Stripe en modo prueba también en producción; telemetría solo en local; no publicar los correos demo de staging y producción; documentar la doble aprobación del Environment de producción en vez de cambiar el pipeline; y lanzar a mano los seeds de cada entorno.
