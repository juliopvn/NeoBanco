# 01 — Requisitos de NeoBanco

> **Versión:** 0.13 · **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-16 · v0.13 (aprobado)
> **Fuentes:** `IDEAS.md` (I), `IDEAS2.md` (I2), `README.md` (R), `PROMPT_NeoBanco.md` (P), entrevista (E1 = respuestas del usuario a la sección 4 del PROMPT; E2 = decisiones de JCPVN del 2026-12-15 sobre pendientes y conflictos).
> **Regla:** nada fuera de estas fuentes entra como hecho. ⏳ = pendiente de decisión humana; ⚠️ = conflicto.
> La IA redacta; **la validación, confirmación y firma son humanas**.

## 1. Contexto

### 1.1 Problema
| Síntoma | Dato | Fuente |
|---|---|---|
| Se necesita la web de un neobanco con alcance acotado (proyecto formativo) | 10 funcionalidades F1–F10 | I, P §1 |
| El dinero debe cuadrar | saldo cuenta = Σ movimientos | R |
| Riesgos explícitos | fallo de abono, retiradas simultáneas, webhook repetido, cuenta en negativo | R |

### 1.2 Objetivo
Cubrir desde el login por magic link hasta operar cuentas, tarjetas, mandatos, tributos, depósitos, retiradas y préstamos, con rol admin que valida préstamos e impersona en solo lectura (P §1).

### 1.3 KPI
| ID | KPI | Actual | Objetivo | Fuente |
|---|---|---|---|---|
| KPI-01 | Invariante contable saldo = Σ movimientos | n/a | 100 % de cuentas, verificado por test | R |
| KPI-02 | Funcionalidades F1–F10 demostrables | 0 | 10 de 10 | P A.12 |
| KPI-03 | Rutas E2E críticas en verde | 0 | 6 de 6 | P A.11 |

### 1.4 Alcance
**Dentro:** F1–F10 de P §1; entornos local, staging y producción (P Bloque B).
**Fuera:** cobro de cuotas de préstamo (E1/Q14); impersonación con operaciones (E1/Q16); descubierto (P Q2, defecto); moneda distinta de EUR (P §0); retiradas reales a banco (Q12, defecto); cuentas externas reales (Q4).

### 1.5 Restricciones de diseño
| ID | Restricción | Fuente |
|---|---|---|
| CON-01 | Next.js 16 App Router, TypeScript estricto | I, P §2 |
| CON-02 | MongoDB con driver nativo + zod, sin ODM; replica set de un nodo en local | I, P §2 |
| CON-03 | Email Mailpit (local) / Resend (desplegado) | I, P §2 |
| CON-04 | Objetos en RustFS (local) / Cloudflare R2 (desplegado), API S3 | I, P §2 |
| CON-05 | Stripe en modo test en todos los entornos | P §7.3 |
| CON-06 | Telemetría OpenTelemetry→OpenObserve solo en local | P §7.4 |
| CON-07 | Código en GitLab, espejo manual a GitHub, CI/CD con GitHub Actions, Vercel + Atlas M0 | P §7 |
| CON-08 | No crear README.md; solo actualizarlo en B.7 | P §0 |
| CON-09 | Una abstracción por servicio externo (`EmailSender`, `ObjectStorage`, `PaymentProvider`, `Telemetry`) | P §2 |
| CON-10 | Todos los archivos de spec versionados y firmados JCPVN; cada cambio registrado y autorizado | P cabecera |
| CON-11 | Diseño de la interfaz con la skill `frontend-design` o equivalente (añadida en v0.13: el PROMPT lo pedía en su tabla de stack y la spec no lo recogía) | P §2 (tabla de stack) |

## 2. Stakeholders
| Nombre | Cargo | Interés | Entrevista |
|---|---|---|---|
| JCPVN | Propietario/validador | Aprobar y firmar specs y fases | E1 |

### 2.1 Roles
| ID | Dispositivo | Capacidades |
|---|---|---|
| ROL-USU | Web | Operar solo sus propias cuentas, tarjetas, mandatos, tributos, depósitos, retiradas y préstamos |
| ROL-ADM | Web | Listar usuarios/cuentas/préstamos pendientes, aprobar/rechazar préstamos, impersonar en solo lectura, emitir cargos de mandato |

## 3. Requisitos funcionales

### 3.1 Autenticación (F10)
| ID | Requisito | Prior. | Fuente |
|---|---|---|---|
| FR-001 | El sistema debe enviar un enlace mágico al email de un usuario existente. | M | I, F10 |
| FR-002 | El sistema debe guardar solo el hash del token del enlace mágico. | M | P A.3 |
| FR-003 | El sistema debe rechazar un token caducado (TTL = `MAGIC_LINK_TTL_MINUTES`, 15 por defecto). | M | P §6.2, A.3 |
| FR-004 | El sistema debe rechazar un token ya usado (un solo uso). | M | P A.3 |
| FR-005 | El sistema debe crear sesión mediante cookie httpOnly y SameSite, con caducidad de 7 días. | M | P A.3, E2 |
| FR-006 | El sistema debe limitar la frecuencia de solicitudes de magic link. | M | P A.11 |
| FR-007 | El sistema debe crear el primer admin por seed con el email de `ADMIN_EMAIL`. | M | E1/Q18 |
| FR-008 | El sistema debe impedir que un usuario vea u opere cuentas ajenas. | M | R, P §5 |
| FR-009 | El sistema debe proteger cada ruta, server action y route handler según rol. | M | P A.3 |

### 3.2 Cuentas (F1)
| ID | Requisito | Prior. | Fuente |
|---|---|---|---|
| FR-010 | El usuario debe poder abrir una cuenta con IBAN ES de dígitos de control válidos y único. | M | I, E1/Q5 |
| FR-011 | El usuario debe poder listar sus cuentas con estado abierta/cerrada. | M | I |
| FR-012 | El usuario debe poder ver el detalle de una cuenta con movimientos paginados. | M | P A.4 |
| FR-013 | El sistema debe permitir cerrar una cuenta solo con saldo 0, sin tarjetas activas y sin mandatos activos. | M | E1/Q6 |
| FR-014 | El sistema debe rechazar operaciones de dinero sobre una cuenta cerrada. | M | P A.4 |

### 3.3 Libro contable y transferencias (F2)
| ID | Requisito | Prior. | Fuente |
|---|---|---|---|
| FR-020 | Toda operación de dinero debe pasar por `postOperation`, que crea movimientos y actualiza saldos en una única transacción. | M | P A.2 |
| FR-021 | `postOperation` debe ser idempotente por clave de idempotencia. | M | P §0 |
| FR-022 | El usuario debe poder transferir entre cuentas de NeoBanco con cargo y abono vinculados por `operacionId`. | M | I, E1/Q4 |
| FR-023 | El usuario debe poder transferir a un IBAN externo simulado, registrándose solo el cargo. | M | E1/Q4 |
| FR-024 | El sistema debe rechazar una transferencia superior al saldo. | M | I |
| FR-025 | El sistema debe rechazar una transferencia con la misma cuenta origen y destino. | M | P A.4 |
| FR-026 | Si falla el abono de una transferencia, el sistema debe revertir el cargo. | M | R |
| FR-027 | El sistema no debe dejar ninguna cuenta con saldo negativo por ninguna vía. | M | R, E1/Q2 |
| FR-028 | El saldo debe ser una proyección `saldoCents` actualizada en la misma transacción que el movimiento, con actualización condicional `saldoCents >= importe` para cargos. | M | E1/Q1,Q3 |

### 3.4 Depósitos y retiradas (F6, F7)
| ID | Requisito | Prior. | Fuente |
|---|---|---|---|
| FR-030 | El usuario debe poder iniciar un depósito con Stripe Checkout sobre una cuenta propia abierta. | M | I, E1/Q11 |
| FR-031 | El sistema debe abonar el depósito solo al recibir el webhook de Stripe con firma válida. | M | P A.5 |
| FR-032 | El sistema debe abonar una sola vez aunque el mismo webhook se entregue varias veces. | M | R |
| FR-033 | El sistema debe rechazar un webhook de firma inválida. | M | P A.5 |
| FR-034 | El usuario debe poder retirar fondos (destino simulado, solo cargo en cuenta). | M | I, E1/Q12 |
| FR-035 | El sistema debe rechazar una retirada superior al saldo. | M | I |
| FR-036 | De dos retiradas simultáneas que superen el saldo, el sistema debe aceptar como máximo las que el saldo cubra. | M | R |

### 3.5 Tarjetas (F3)
| ID | Requisito | Prior. | Fuente |
|---|---|---|---|
| FR-040 | El usuario debe poder crear una tarjeta de débito o crédito asociada a una cuenta propia. | M | I, I2 |
| FR-041 | El sistema debe mostrar el número de tarjeta enmascarado (solo últimos 4 dígitos). | M | P §3 |
| FR-042 | Cada tarjeta debe tener un límite en céntimos. | M | I |
| FR-043 | El usuario debe poder simular compras con tarjeta. | M | E1/Q8 |
| FR-044 | Una compra con débito debe cargar la cuenta al instante y rechazarse si el gasto acumulado de ese día (UTC) supera el límite de la tarjeta. | M | E1/Q7, E2/P-01 |
| FR-045 | Una compra con crédito debe acumularse hasta el límite sin cargar la cuenta hasta su liquidación. | M | E1/Q7 |
| FR-046 | El usuario debe poder liquidar el crédito dispuesto mediante acción explícita, cargándose en su cuenta el importe dispuesto (requiere saldo suficiente) y liberando el límite. | M | E1/Q7, E2/P-04 |
| FR-047 | El sistema debe rechazar una compra que supere el límite. | M | I |
| FR-048 | El sistema debe rechazar una compra de débito sin saldo suficiente. | M | P A.6 |
| FR-049 | El usuario debe ver los movimientos de tarjeta tanto de débito como de crédito. | M | I2 |
| FR-095 | El usuario debe poder cancelar una tarjeta propia; una tarjeta de crédito con crédito dispuesto pendiente no puede cancelarse hasta liquidarlo (v0.7; necesario para BR-02 y el estado `activa→cancelada`). | M | E2/A.6, P §3 |

### 3.6 Domiciliaciones (F4)
| ID | Requisito | Prior. | Fuente |
|---|---|---|---|
| FR-050 | El usuario debe poder crear un mandato asociado a una cuenta propia con referencia, empresa y fecha. | M | I |
| FR-051 | El sistema debe mostrar la cuenta asociada a cada mandato. | M | I2 |
| FR-052 | El usuario debe poder cancelar un mandato. | M | P A.7 |
| FR-053 | El admin debe poder emitir un cargo contra un mandato activo. | M | E1/Q10 |
| FR-054 | El sistema debe rechazar un cargo contra un mandato cancelado. | M | P A.7 |
| FR-055 | El sistema debe rechazar un cargo de mandato superior al saldo. | M | I, FR-027 |

### 3.7 Tributos (F5)
| ID | Requisito | Prior. | Fuente |
|---|---|---|---|
| FR-060 | El sistema debe ofrecer un catálogo de tributos (emisora, ayuntamiento). | M | I, E1/Q9 |
| FR-061 | El usuario debe poder pagar un tributo con referencia e importe libre (introducido por el usuario) desde una cuenta propia. | M | I, E2/P-06 |
| FR-062 | El sistema debe mostrar con qué cuenta se pagó cada tributo. | M | I2 |
| FR-063 | El sistema debe rechazar el pago de un tributo superior al saldo. | M | P A.7 |
| FR-064 | El sistema debe generar un justificante PDF del pago y guardarlo en almacenamiento S3. Si falla el almacenamiento, el pago se mantiene y el justificante se regenera al solicitarlo. | M | E1/Q19, E2/F-07 |
| FR-065 | El justificante solo debe ser accesible por su dueño. | M | P A.7 |

### 3.8 Préstamos (F8)
| ID | Requisito | Prior. | Fuente |
|---|---|---|---|
| FR-070 | El usuario debe poder solicitar un préstamo (cantidad, meses, tipo personal/coche/hipoteca simplificada, cuenta destino). Límites [SUPUESTO] (v0.9): cantidad de 1 céntimo a 1.000.000 € y de 1 a 480 meses. | M | I, E1/Q15 |
| FR-071 | El admin debe poder aprobar o rechazar una solicitud en estado `solicitado`, con motivo en el rechazo. | M | I2, E1/Q13 |
| FR-072 | El usuario debe poder aceptar un préstamo `aprobado`. | M | I, E1/Q13 |
| FR-073 | Al aceptar, el sistema debe abonar la cantidad en la cuenta destino de forma atómica. | M | P A.8 |
| FR-074 | El sistema debe rechazar transiciones de estado inválidas. | M | P A.8 |
| FR-075 | Aceptar dos veces debe abonar una sola vez. | M | P A.8 |
| FR-076 | Un usuario no debe poder aprobar su propia solicitud. | M | P A.8 |
| FR-077 | Un préstamo `aprobado` no aceptado debe pasar a `expirado` cuando su edad desde la aprobación sea ≥ 7 días (UTC), evaluado al consultar o aceptar. | S | E1/Q13, E2/P-03 |
| FR-078 | El sistema debe mostrar TIN fijo por tipo (personal 8 %, coche 6 %, hipoteca simplificada 3 %) y un cuadro de amortización informativo de sistema francés (cuota constante), sin generar movimientos. | S | E1/Q14, E2/P-02 |
| FR-079 | El usuario debe poder adjuntar documentos a la solicitud, almacenados en S3. [SUPUESTO] (v0.9): PDF, PNG o JPEG de hasta 4 MB (límite de cuerpo de Vercel), hasta 5 por solicitud y solo mientras está `solicitado`; el solicitante y el admin los ven. | S | E1/Q19 |

### 3.9 Admin e impersonación (F9)
| ID | Requisito | Prior. | Fuente |
|---|---|---|---|
| FR-080 | El admin debe poder listar usuarios (nombre, email y rol; nunca el DNI), cuentas y préstamos pendientes, y —ampliación v0.10 para poder emitir cargos (FR-053)— los mandatos activos. | M | P A.9 |
| FR-081 | El admin debe poder impersonar a un usuario para ver sus cuentas. Solo se impersona a un `usuario` (no a otro admin) y hay una impersonación activa por admin como máximo (v0.10). | M | I2 |
| FR-082 | Durante la impersonación el sistema debe mostrar un banner permanente. | M | E1/Q17 |
| FR-083 | Durante la impersonación el sistema debe rechazar toda operación de dinero o escritura (solo lectura). | M | E1/Q16 |
| FR-084 | El sistema debe registrar cada impersonación en `auditoriaImpersonacion` (admin, usuario, inicio, fin). | M | E1/Q17 |
| FR-085 | El admin debe poder salir de la impersonación de forma explícita. | M | P A.9 |
| FR-086 | Un usuario sin rol admin no debe poder impersonar. | M | P A.9 |

### 3.10 Transversales
| ID | Requisito | Prior. | Fuente |
|---|---|---|---|
| FR-090 | Toda entidad debe tener `_id` y auditoría (`createdAt`, `createdBy`, `updatedAt`, `updatedBy`). | M | I, P §3 |
| FR-091 | La integridad referencial debe comprobarse en la capa de servicio. | M | I, P §3 |
| FR-092 | Los seeds deben ser idempotentes y usar los servicios de dominio. | M | P A.10 |
| FR-093 | `seed:reset` debe estar bloqueado si `APP_ENV=production`. | M | P A.10 |
| FR-094 | La app debe exponer un healthcheck de Mongo, SMTP y S3. | M | P A.1 |

## 4. Requisitos no funcionales
| ID | Categoría | Requisito | Métrica | Fuente |
|---|---|---|---|---|
| NFR-001 | Fiabilidad | El dinero se representa como `amountCents` entero (`z.number().int()`), moneda EUR. | 0 floats en dominio | P §0 |
| NFR-002 | Fiabilidad | Toda operación que mueve dinero es atómica (transacción Mongo). | rollback verificado por test | P §0 |
| NFR-003 | Fiabilidad | Toda operación que mueve dinero es idempotente. | misma clave ⇒ 1 efecto | P §0 |
| NFR-004 | Fiabilidad | Invariante `saldoCents == Σ movimientos` por cuenta. | 100 % cuentas | R |
| NFR-005 | Seguridad | Cabeceras de seguridad y CSP reales. | verificadas por test | P A.11 |
| NFR-006 | Seguridad | Rate limit del magic link. | 5 solicitudes / 15 min por email | P A.11, E2/P-05 |
| NFR-007 | Seguridad | Logs sin DNI, número de tarjeta ni tokens. | 0 apariciones en test | P A.10 |
| NFR-008 | Mantenibilidad | Configuración validada con zod al arrancar y coincidente 1:1 con `.env.example`. | test | P §6.2 |
| NFR-009 | Mantenibilidad | Conexión Mongo singleton reutilizada. | 1 cliente por proceso | P §2 |
| NFR-010 | Observabilidad | Telemetría OTel→OpenObserve activa en local; `OTEL_ENABLED=false` fuera. | — | CON-06 |
| NFR-011 | Observabilidad | Logs JSON a stdout con `operacionId`, siempre. `operacionId` es el de la operación de dinero cuando el log trata de ella; si no, el de la petición (`x-request-id`) o, fuera de peticiones, el del proceso o de la ejecución de seeds (v0.11). | — | P B.6 |
| NFR-012 | Mantenibilidad | Servicios externos tras abstracción seleccionada por variables de entorno. | cambio solo de config | CON-09 |
| NFR-013 | Mantenibilidad | Dominio puro separado de Next.js y Mongo. | tests unitarios sin I/O | P §2 |
| NFR-014 | Rendimiento | Latencia de operaciones de dinero. | p95 ≤ 500 ms en local | E2/P-05 |
| NFR-015 | Usabilidad | Accesibilidad de la UI. | WCAG 2.1 AA | E2/P-05 |
| NFR-016 | Calidad | La documentación no afirma en presente nada no construido y verificado. | revisión A.11 | R, P §0 |
| NFR-017 | Seguridad | Ningún secreto ni email/dato personal real en el repo. | grep limpio | P §6.1 |
| NFR-018 | Calidad | Los tests no siembran saldos saltándose el dominio ni llaman a endpoints inexistentes. | revisión | P §0 |

## 5. Requisitos regulatorios
| ID | Norma | Requisito | Fuente |
|---|---|---|---|
| REG-001 | PCI DSS (delegación) | La app no recibe ni guarda datos de tarjeta de pago (Stripe Checkout alojado). | I, E1/Q11, E2/P-05 |
| REG-002 | Protección de datos | DNI y email no se escriben en logs ni en el repo. | P §6.1, E2/P-05 |

## 6. Requisitos operativos
| ID | Requisito | Fuente |
|---|---|---|
| OPS-001 | Nada se despliega sin tests en verde; secretos solo en GitHub Secrets/Vercel. | P B.3 |
| OPS-002 | Staging en push a `main` (GitHub); producción en tag `v*` con aprobación manual. | P B |
| OPS-003 | Seeds por entorno (`local`, `staging`, `production`) como workflow manual en desplegados. | P A.10, B.3 |
| OPS-004 | Rollback re-promoviendo el despliegue anterior en Vercel. | P B.6 |
| OPS-005 | Espejo manual GitLab → GitHub documentado. | P B.3 |
| OPS-006 | Backups/RPO/RTO: no definidos (fuera de alcance: proyecto de formación con Atlas M0). | E2/P-05 |

## 7. Conflictos y pendientes

### 7.1 Conflictos
| ID | Conflicto | Fuentes | Resolución propuesta |
|---|---|---|---|
| ✅ C-01 | El modelo de IDEAS usa `saldo`/`importe` (sin tipo) y el PROMPT exige céntimos enteros. | I vs P §0 | Usar `saldoCents`/`importeCents`. Validar. **Resuelto: confirmado por JCPVN (E2, 2026-12-15).** |
| ✅ C-02 | IDEAS pide telemetría OpenObserve; el PROMPT la desactiva en staging/prod. | I vs P §7.4 | Cumplir en local; documentar la limitación (P B.6). Validar. **Resuelto: confirmado por JCPVN (E2, 2026-12-15).** |
| ✅ C-03 | Staging como despliegue *Preview* de Vercel con alias fijo es [SUPUESTO]. | P B | Aceptar o usar proyecto Vercel separado. **Resuelto: confirmado por JCPVN (E2, 2026-12-15).** |
| ✅ C-04 | IDEAS2 pide que el admin "pueda impersonarse"; E1 limita a solo lectura. | I2 vs E1 | Solo lectura (decisión E1). **Resuelto: confirmado por JCPVN (E2, 2026-12-15).** |

### 7.2 Pendientes ⏳
| ID | Pendiente | Responsable |
|---|---|---|
| ✅ P-01 | Límite diario de débito (importe) | JCPVN — **Resuelto (E2): el límite diario es el `limiteCents` de la tarjeta; día en UTC.** |
| ✅ P-02 | TIN fijo por tipo de préstamo (3 valores) | JCPVN — **Resuelto (E2): personal 8 %, coche 6 %, hipoteca 3 %; cuadro francés.** |
| ✅ P-03 | Plazo de expiración de préstamo aprobado (FR-077) | JCPVN — **Resuelto (E2): 7 días; expira con edad ≥ 7 días.** |
| ✅ P-04 | Mecanismo de liquidación de crédito (FR-046): propuesta, acción explícita del usuario por el importe dispuesto | JCPVN — **Resuelto (E2): acción explícita del usuario.** |
| ✅ P-05 | NFR-006, NFR-014, NFR-015, REG-001, REG-002, OPS-006 (valores propuestos) | JCPVN — **Resuelto (E2): valores confirmados; OPS-006 fuera de alcance.** |
| ✅ P-06 | ¿Un mismo tributo del catálogo requiere importe libre o fijo? (I solo da emisora, ayto) | JCPVN — **Resuelto (E2): importe libre.** |

## 8. Glosario
**Cuenta:** contenedor de saldo con IBAN. **Movimiento:** apunte inmutable en una cuenta. **Operación:** conjunto de movimientos con un `operacionId`. **Libro contable:** servicio `postOperation`. **Idempotencia:** misma clave ⇒ mismo resultado sin efecto duplicado. **Mandato:** autorización de domiciliación. **Tributo:** impuesto municipal (emisora + ayuntamiento). **Magic link:** enlace de un solo uso para iniciar sesión. **Impersonación:** admin viendo como un usuario, en solo lectura. **Gate:** lista de comprobación aprobada por el humano. **TIN:** tipo de interés nominal.
