# 02 — Criterios de aceptación

> **Versión:** 0.11 · **Estado:** Aprobado · **Firma:** JCPVN · 2026-12-15 · v0.11 (aprobado)
> FR → BDD (`AC-FR-nnn-n`); NFR/REG/OPS → EARS (`EARS-<req>-n`). Importes en céntimos.
> Patrones EARS usados: Ubicuo, Evento, Estado, No deseado.
> Datos de ejemplo ficticios (`ana@example.com`, IBAN ES de prueba).

## Parte A — BDD

```gherkin
Característica: Autenticación por magic link
  Antecedentes:
    Dado el usuario "ana@example.com" con rol usuario y TTL de 15 minutos

  # AC-FR-001-1
  Escenario: Solicitud correcta
    Cuando solicita un enlace para "ana@example.com"
    Entonces Mailpit recibe 1 email con un enlace a /api/auth/verify?token=...
  # AC-FR-001-2
  Escenario: Email inexistente
    Cuando solicita un enlace para "nadie@example.com"
    Entonces la respuesta es idéntica a la del caso válido y no se envía email
  # AC-FR-002-1
  Escenario: Token guardado con hash
    Cuando se genera el token
    Entonces la colección magicLinkToken contiene solo el hash y nunca el token en claro
  # AC-FR-003-1
  Esquema del escenario: Caducidad
    Dado un token emitido hace <min> minutos
    Cuando se verifica
    Entonces el resultado es <res>
    Ejemplos:
      | min | res       |
      | 14  | aceptado  |
      | 15  | rechazado |
      | 16  | rechazado |
  # AC-FR-004-1
  Escenario: Reutilización
    Dado un token ya verificado
    Cuando se verifica de nuevo
    Entonces es rechazado y no se crea sesión nueva
  # AC-FR-005-1
  Escenario: Cookie de sesión
    Cuando se verifica un token válido
    Entonces la cookie es httpOnly y SameSite=Lax (o Strict)
  # AC-FR-005-2
  Esquema del escenario: Caducidad de la sesión
    Dado una sesión creada hace <dias>
    Cuando se usa
    Entonces el resultado es <res>
    Ejemplos:
      | dias                | res       |
      | 6 días 23 h 59 min  | válida    |
      | 7 días              | rechazada |
  # AC-FR-006-1
  Escenario: Rate limit
    Cuando se hacen 6 solicitudes seguidas para el mismo email (umbral: 5 por 15 min)
    Entonces la sexta devuelve 429 y no envía email
    # Limitación conocida (v0.4): el 429 solo aparece para emails registrados, porque el contador son los tokens emitidos; un email inexistente siempre recibe 202 (AC-FR-001-2).
  # AC-FR-007-1
  Escenario: Seed del admin
    Dado ADMIN_EMAIL definido
    Cuando se ejecuta el seed dos veces
    Entonces existe exactamente 1 usuario admin con ese email
  # AC-FR-008-1 / AC-FR-009-1
  Escenario: Cuenta ajena
    Dado la cuenta A de Ana y la sesión de Bruno (usuario)
    Cuando Bruno pide GET /api/cuentas/{A} o intenta transferir desde A
    Entonces recibe 403/404 y no cambia ningún dato
  # AC-FR-009-2
  Escenario: Sin sesión
    Cuando se invoca una server action sin sesión
    Entonces se rechaza con 401

Característica: Cuentas
  Antecedentes:
    Dado el usuario Ana con sesión
  # AC-FR-010-1
  Escenario: Abrir cuenta
    Cuando abre una cuenta
    Entonces se crea con estado abierta, saldoCents 0 y un IBAN ES de 24 caracteres con dígitos de control válidos
  # AC-FR-010-2
  Escenario: IBAN único
    Dado un IBAN ya existente
    Cuando se intenta insertar otra cuenta con ese IBAN
    Entonces el índice único lo rechaza
  # AC-FR-011-1
  Escenario: Listar
    Dado que Ana tiene 2 cuentas y Bruno 1
    Cuando Ana lista
    Entonces ve exactamente 2
  # AC-FR-012-1
  Escenario: Paginación
    Dado una cuenta con 25 movimientos y tamaño de página 10
    Cuando pide la página 3
    Entonces recibe 5 movimientos ordenados del más reciente al más antiguo
  # AC-FR-013-1
  Esquema del escenario: Cierre
    Dado una cuenta con saldo <saldo>, <tarj> tarjetas activas y <man> mandatos activos
    Cuando intenta cerrarla
    Entonces el resultado es <res>
    Ejemplos:
      | saldo | tarj | man | res       |
      | 0     | 0    | 0   | cerrada   |
      | 1     | 0    | 0   | rechazado |
      | 0     | 1    | 0   | rechazado |
      | 0     | 0    | 1   | rechazado |
  # AC-FR-014-1
  Escenario: Operar cuenta cerrada
    Dado una cuenta cerrada
    Cuando se intenta un depósito, retirada o transferencia
    Entonces se rechaza con ACCOUNT_CLOSED y no hay movimientos nuevos

Característica: Libro contable y transferencias
  Antecedentes:
    Dado la cuenta A con 10000 céntimos y la cuenta B con 0 de Ana y Bruno
  # AC-FR-020-1
  Escenario: Atomicidad
    Cuando se postea una operación de 2 movimientos y falla el segundo
    Entonces no queda ningún movimiento y los saldos no cambian
  # AC-FR-021-1
  Escenario: Idempotencia
    Cuando se postea 3 veces la misma clave "k1"
    Entonces hay 1 operación y las 3 respuestas son iguales
  # AC-FR-022-1
  Escenario: Transferencia interna
    Cuando Ana transfiere 2500 de A a B
    Entonces A=7500, B=2500 y ambos movimientos comparten operacionId
  # AC-FR-023-1
  Escenario: Transferencia externa simulada
    Cuando Ana transfiere 1000 a un IBAN externo
    Entonces A baja 1000 y solo existe el movimiento de cargo
  # AC-FR-024-1
  Esquema del escenario: Límite de saldo
    Cuando se transfieren <imp> desde A (saldo 10000)
    Entonces el resultado es <res>
    Ejemplos:
      | imp   | res       |
      | 9999  | aceptado  |
      | 10000 | aceptado  |
      | 10001 | rechazado |
  # AC-FR-025-1
  Escenario: Mismo origen y destino
    Cuando se transfiere de A a A
    Entonces se rechaza con SAME_ACCOUNT
  # AC-FR-026-1
  Escenario: Fallo del abono
    Dado que el abono en B falla en la transacción
    Cuando se transfieren 2500 de A a B
    Entonces A sigue en 10000 y no hay movimientos
  # AC-FR-027-1
  Escenario: Nunca negativo
    Cuando se lanzan 5 cargos concurrentes de 3000 sobre A (10000)
    Entonces se aceptan 3, se rechazan 2 y A=1000
  # AC-FR-028-1
  Escenario: Invariante
    Dado cualquier secuencia de operaciones válidas
    Entonces saldoCents de cada cuenta == suma de importeCents con signo de sus movimientos

Característica: Depósitos y retiradas
  # AC-FR-030-1
  Escenario: Iniciar depósito
    Cuando Ana crea un depósito de 5000 sobre A
    Entonces se crea una sesión Stripe Checkout y un depositoStripe en estado pendiente sin cambiar el saldo
  # AC-FR-031-1
  Escenario: Abono por webhook
    Cuando llega checkout.session.completed con firma válida por 5000
    Entonces A sube 5000 con un movimiento tipo deposito
  # AC-FR-032-1
  Escenario: Webhook repetido
    Cuando el mismo evento llega 3 veces
    Entonces A sube 5000 una sola vez
  # AC-FR-033-1
  Escenario: Firma inválida
    Cuando llega un evento con firma incorrecta
    Entonces responde 400 y no cambia ningún dato
  # AC-FR-034-1
  Escenario: Retirada
    Cuando Ana retira 3000 de A (10000)
    Entonces A=7000 con movimiento tipo retirada
  # AC-FR-035-1
  Esquema del escenario: Límite de retirada
    Cuando retira <imp> con saldo 10000
    Entonces el resultado es <res>
    Ejemplos:
      | imp   | res       |
      | 10000 | aceptado  |
      | 10001 | rechazado |
  # AC-FR-036-1
  Escenario: Retiradas simultáneas
    Cuando se lanzan 2 retiradas simultáneas de 6000 con saldo 10000
    Entonces una se acepta, otra se rechaza y A=4000

Característica: Tarjetas
  Antecedentes:
    Dado la cuenta A con 10000 céntimos
  # AC-FR-040-1
  Escenario: Crear
    Cuando Ana crea una tarjeta de débito con límite 5000 sobre A
    Entonces queda asociada a A en estado activa
  # AC-FR-041-1
  Escenario: Máscara
    Cuando se lista la tarjeta
    Entonces solo se ven los últimos 4 dígitos y el número completo no aparece en respuestas ni logs
  # AC-FR-042-1
  Escenario: Límite obligatorio
    Cuando se crea una tarjeta sin límite o con límite no entero
    Entonces se rechaza por validación zod
  # AC-FR-043-1
  Escenario: Simulador
    Cuando Ana simula una compra "Supermercado" de 1500 con la tarjeta
    Entonces se crea un tarjetaMovimiento
  # AC-FR-045-1
  Escenario: Crédito acumula
    Dado una tarjeta de crédito con límite 20000
    Cuando se hacen compras de 12000 y 8000
    Entonces el dispuesto es 20000 y el saldo de A no cambia
  # AC-FR-047-1
  Esquema del escenario: Límite de gasto de crédito
    Dado una tarjeta de crédito con límite 20000 y dispuesto 19000
    Cuando compra <imp>
    Entonces el resultado es <res>
    Ejemplos:
      | imp  | res       |
      | 1000 | aceptado  |
      | 1001 | rechazado |
  # AC-FR-048-1
  Escenario: Débito sin saldo
    Dado la cuenta A con 500
    Cuando se compra 501 con débito
    Entonces se rechaza y no hay movimientos
  # AC-FR-044-1
  Esquema del escenario: Límite diario de débito
    Dado una tarjeta de débito con límite 5000, gastado hoy 4000 (UTC) y la cuenta A con 10000
    Cuando compra <imp>
    Entonces el resultado es <res>
    Ejemplos:
      | imp  | res       |
      | 1000 | aceptado  |
      | 1001 | rechazado |
  # AC-FR-044-2
  Escenario: Nuevo día
    Dado la misma tarjeta con gastado 5000 el día anterior (UTC)
    Cuando compra 5000 al día siguiente
    Entonces se acepta
  # AC-FR-046-1
  Escenario: Liquidar crédito
    Dado una tarjeta de crédito con límite 20000, dispuesto 8000 y la cuenta A con 10000
    Cuando Ana liquida
    Entonces A=2000, dispuesto=0 y existe un movimiento de la cuenta por 8000
  # AC-FR-046-2
  Escenario: Liquidar sin saldo
    Dado dispuesto 12000 y la cuenta A con 10000
    Cuando Ana liquida
    Entonces se rechaza con INSUFFICIENT_FUNDS y A y dispuesto no cambian
  # AC-FR-049-1
  Escenario: Movimientos visibles
    Dado compras con una tarjeta de débito y otra de crédito
    Cuando Ana ve los movimientos de cada tarjeta
    Entonces aparecen todas las compras de cada una
  # AC-FR-095-1
  Escenario: Cancelar tarjeta
    Dado una tarjeta de débito activa de Ana
    Cuando Ana la cancela
    Entonces estado=cancelada, rechaza nuevas compras con INVALID_TRANSITION y su cuenta puede cerrarse si el saldo es 0
  # AC-FR-095-2
  Escenario: Cancelar crédito con deuda
    Dado una tarjeta de crédito con dispuesto 3000
    Cuando Ana intenta cancelarla
    Entonces se rechaza con INVALID_TRANSITION; tras liquidar (dispuesto 0) se cancela

Característica: Domiciliaciones
  # AC-FR-050-1
  Escenario: Crear mandato
    Cuando Ana crea el mandato "MND-001" con empresa "Luz SA" sobre A
    Entonces queda activo y asociado a A
  # AC-FR-051-1
  Escenario: Cuenta visible
    Cuando Ana lista mandatos
    Entonces cada mandato muestra el IBAN de su cuenta
  # AC-FR-052-1
  Escenario: Cancelar
    Cuando Ana cancela "MND-001"
    Entonces estado=cancelada
  # AC-FR-053-1
  Escenario: Cargo de mandato
    Cuando el admin emite un cargo de 4500 sobre "MND-001" activo con saldo 10000
    Entonces A=5500 con movimiento tipo domiciliacion
  # AC-FR-054-1
  Escenario: Mandato cancelado
    Cuando el admin emite un cargo sobre un mandato cancelado
    Entonces se rechaza con MANDATE_CANCELLED
  # AC-FR-055-1
  Escenario: Cargo sin saldo
    Cuando el cargo es 10001 con saldo 10000
    Entonces se rechaza y A no cambia

Característica: Tributos
  # AC-FR-060-1
  Escenario: Catálogo
    Cuando se lista el catálogo
    Entonces cada tributo tiene emisora y ayuntamiento
  # AC-FR-061-1 / AC-FR-062-1
  Escenario: Pago
    Cuando Ana paga 8000 del tributo T con referencia "REF-123" desde A (10000)
    Entonces A=2000 y el pago muestra la cuenta A
  # AC-FR-063-1
  Escenario: Sin saldo
    Cuando paga 10001 con saldo 10000
    Entonces se rechaza
  # AC-FR-064-1
  Escenario: Justificante
    Cuando se paga un tributo
    Entonces existe un PDF en S3 referenciado por el pago
  # AC-FR-064-2
  Escenario: S3 caído al generar el justificante
    Dado que el almacenamiento S3 no responde
    Cuando Ana paga 8000 del tributo T desde A (10000)
    Entonces A=2000, el pago existe sin justificanteKey y al pedir el justificante se regenera y se guarda
  # AC-FR-065-1
  Escenario: Justificante ajeno
    Cuando Bruno pide el justificante de Ana
    Entonces recibe 403/404

Característica: Préstamos
  # AC-FR-070-1
  Escenario: Solicitar
    Cuando Ana solicita 100000 a 24 meses tipo personal con destino A
    Entonces estado=solicitado
  # AC-FR-070-2
  Esquema del escenario: Límites de la solicitud (v0.9)
    Cuando Ana solicita <cantidad> céntimos a <meses> meses
    Entonces el resultado es <res>
    Ejemplos:
      | cantidad  | meses | res       |
      | 100000000 | 480   | aceptado  |
      | 100000001 | 12    | rechazado |
      | 100000    | 481   | rechazado |
      | 0         | 12    | rechazado |
      | 100000    | 0     | rechazado |
  # AC-FR-071-1
  Escenario: Aprobar y rechazar
    Cuando el admin aprueba una solicitud, y rechaza otra con motivo "Ingresos insuficientes"
    Entonces estados aprobado y rechazado; el rechazo sin motivo se rechaza
  # AC-FR-072-1 / AC-FR-073-1
  Escenario: Aceptar
    Dado un préstamo aprobado de 100000
    Cuando Ana lo acepta
    Entonces estado=aceptado y A sube 100000 en una sola operación
  # AC-FR-073-2
  Escenario: Cuenta destino cerrada (v0.11)
    Dado un préstamo aprobado y su cuenta destino cerrada después
    Cuando Ana intenta aceptarlo
    Entonces se rechaza con ACCOUNT_CLOSED, no hay ningún movimiento y el préstamo sigue aprobado hasta que expire
  # AC-FR-074-1
  Esquema del escenario: Transiciones inválidas
    Dado un préstamo en <desde>
    Cuando se intenta <accion>
    Entonces resultado <res>
    Ejemplos:
      | desde      | accion   | res       |
      | solicitado | aceptar  | rechazado |
      | rechazado  | aprobar  | rechazado |
      | aceptado   | rechazar | rechazado |
  # AC-FR-075-1
  Escenario: Aceptar dos veces
    Cuando se acepta 2 veces el mismo préstamo
    Entonces A sube 100000 una sola vez
  # AC-FR-076-1
  Escenario: Autoaprobación
    Cuando un usuario (no admin) intenta aprobar su propia solicitud
    Entonces 403
  # AC-FR-077-1
  Esquema del escenario: Expiración
    Dado un préstamo aprobado hace <edad>
    Cuando Ana intenta aceptarlo
    Entonces el resultado es <res>
    Ejemplos:
      | edad               | res                                  |
      | 6 días 23 h 59 min | aceptado                             |
      | 7 días             | rechazado y el estado pasa a expirado |
      | 8 días             | rechazado y el estado pasa a expirado |
  # AC-FR-078-1
  Esquema del escenario: TIN por tipo
    Cuando Ana consulta una solicitud de tipo <tipo>
    Entonces ve TIN <tin>
    Ejemplos:
      | tipo       | tin  |
      | personal   | 8 %  |
      | coche      | 6 %  |
      | hipoteca   | 3 %  |
  # AC-FR-078-2
  Escenario: Cuadro de amortización informativo
    Dado una solicitud de 100000 céntimos, 12 meses, tipo personal (TIN 8 %)
    Cuando Ana ve el cuadro
    Entonces la cuota es 8699 los meses 1 a 11, la del mes 12 es 8697, la suma de cuotas es 104386, el saldo final es 0 y no se crea ningún movimiento
  # AC-FR-079-1
  Escenario: Adjuntar documento
    Cuando Ana adjunta un documento a su solicitud
    Entonces queda guardado en S3 y referenciado por la solicitud
  # AC-FR-079-2
  Escenario: Documento ajeno
    Cuando un usuario que no es el solicitante ni admin pide el documento
    Entonces 403/404
  # AC-FR-079-3
  Escenario: El admin ve el adjunto al validar (v0.4)
    Dado la solicitud de Ana con un documento adjunto
    Cuando un admin pide el documento
    Entonces lo recibe y no se modifica la solicitud
  # AC-FR-079-4
  Esquema del escenario: Reglas de los adjuntos (v0.9)
    Dado una solicitud de Ana en estado <estado> con <n> documentos
    Cuando adjunta un archivo <archivo>
    Entonces el resultado es <res>
    Ejemplos:
      | estado     | n | archivo                              | res       |
      | solicitado | 0 | PDF de 4 MB                          | aceptado  |
      | solicitado | 0 | PDF de 4 MB + 1 byte                 | rechazado |
      | solicitado | 0 | texto declarado como PDF             | rechazado |
      | solicitado | 4 | PNG válido                           | aceptado  |
      | solicitado | 5 | PDF válido                           | rechazado |
      | aprobado   | 0 | PDF válido                           | rechazado |

Característica: Admin e impersonación
  # AC-FR-080-1
  Escenario: Listados
    Cuando el admin abre el panel
    Entonces ve todos los usuarios, sus cuentas y los préstamos en estado solicitado
  # AC-FR-080-2
  Escenario: Datos del panel (v0.10)
    Cuando el admin consulta los usuarios y los mandatos activos
    Entonces cada usuario muestra nombre, email y rol pero nunca el DNI, y los mandatos cancelados no aparecen
  # AC-FR-081-1 / AC-FR-082-1 / AC-FR-084-1
  Escenario: Impersonar
    Cuando el admin impersona a Ana
    Entonces ve las cuentas de Ana, hay banner visible y existe un registro de auditoría con inicio
  # AC-FR-081-2
  Escenario: A quién se impersona (v0.10)
    Cuando el admin intenta impersonar a otro admin o a un usuario inexistente, o empieza otra impersonación teniendo una activa
    Entonces se rechaza y no se crea ningún registro de auditoría
  # AC-FR-083-1
  Escenario: Solo lectura
    Dado impersonación activa
    Cuando intenta transferir, retirar o crear algo
    Entonces 403 IMPERSONATION_READ_ONLY y nada cambia
  # AC-FR-083-2
  Escenario: Solo lectura en el proxy y en los servicios (v0.10)
    Dado impersonación activa
    Cuando se envía cualquier petición que no sea GET (salvo salir), incluido cerrar sesión, o se llama a un servicio de escritura
    Entonces 403 IMPERSONATION_READ_ONLY y no cambia ningún dato
  # AC-FR-085-1
  Escenario: Salida
    Cuando el admin sale
    Entonces el banner desaparece y la auditoría registra fin
  # AC-FR-085-2
  Escenario: Salir revoca en servidor (v0.10)
    Dado una impersonación terminada
    Cuando se usa la cookie que aún llevaba la impersonación
    Entonces la sesión vuelve a ser la del admin y salir de nuevo es INVALID_TRANSITION
  # AC-FR-086-1
  Escenario: Usuario normal
    Cuando un usuario intenta impersonar
    Entonces 403 y no hay registro de auditoría

Característica: Transversales
  # AC-FR-090-1
  Escenario: Auditoría
    Cuando se crea y se modifica cualquier entidad
    Entonces createdAt/By y updatedAt/By están informados
  # AC-FR-091-1
  Escenario: Integridad referencial
    Cuando se crea una tarjeta con cuenta_id inexistente
    Entonces se rechaza
  # AC-FR-092-1
  Escenario: Seeds idempotentes
    Cuando se ejecuta el seed dos veces
    Entonces no hay duplicados y todos los saldos cumplen el invariante
  # AC-FR-093-1
  Escenario: Reset bloqueado
    Dado APP_ENV=production
    Cuando se ejecuta seed:reset
    Entonces aborta sin borrar nada
  # AC-FR-094-1
  Escenario: Healthcheck
    Cuando se detiene Mailpit
    Entonces el healthcheck informa SMTP caído
```

### Sin criterio por información pendiente
Ninguno (E2, 2026-12-15): FR-044, 046, 077, 078 y 079 tienen ya su criterio.

## Parte B — EARS

### B.1 NFR
| ID | Patrón | Criterio |
|---|---|---|
| EARS-NFR-001-1 | Ubicuo | El sistema deberá representar todo importe como entero de céntimos; un importe con decimales deberá ser rechazado por zod. |
| EARS-NFR-002-1 | No deseado | Si falla cualquier escritura de una operación de dinero, entonces el sistema deberá revertir todas las escrituras de esa operación. |
| EARS-NFR-003-1 | Evento | Cuando se recibe una clave de idempotencia repetida, el sistema deberá devolver el resultado original sin nuevo efecto. |
| EARS-NFR-004-1 | Ubicuo | El sistema deberá mantener saldoCents igual a la suma de movimientos de cada cuenta. |
| EARS-NFR-005-1 | Ubicuo | El sistema deberá enviar cabeceras de seguridad y una CSP en cada respuesta HTML. |
| EARS-NFR-006-1 | No deseado | Si se supera el límite de solicitudes de magic link, entonces el sistema deberá responder 429. |
| EARS-NFR-007-1 | Ubicuo | El sistema no deberá escribir DNI, número de tarjeta ni tokens en logs ni trazas. |
| EARS-NFR-008-1 | No deseado | Si falta una variable de entorno obligatoria, entonces el sistema deberá no arrancar indicando cuál. |
| EARS-NFR-009-1 | Ubicuo | El sistema deberá reutilizar un único cliente Mongo por proceso. |
| EARS-NFR-010-1 | Estado | Mientras OTEL_ENABLED=false, el sistema no deberá exportar telemetría. |
| EARS-NFR-011-1 | Ubicuo | El sistema deberá escribir logs JSON con operacionId a stdout. |
| EARS-NFR-012-1 | Evento | Cuando cambia EMAIL_PROVIDER o la configuración S3, el sistema deberá usar el otro adaptador sin cambios de dominio. |
| EARS-NFR-013-1 | Ubicuo | El dominio no deberá importar Next.js ni el driver de Mongo. |
| EARS-NFR-014-1 | Evento | Cuando se ejecuta una operación de dinero, el sistema deberá responder con p95 ≤ 500 ms en local. |
| EARS-NFR-015-1 | Ubicuo | La UI deberá cumplir WCAG 2.1 AA. |
| EARS-NFR-016-1 | Ubicuo | La documentación deberá marcar como pendiente todo lo no construido. |
| EARS-NFR-017-1 | Ubicuo | El repositorio no deberá contener secretos ni emails reales. |
| EARS-NFR-018-1 | Ubicuo | Los tests deberán crear saldos solo mediante servicios de dominio. |

### B.2 REG
| ID | Patrón | Criterio |
|---|---|---|
| EARS-REG-001-1 | Ubicuo | El sistema no deberá recibir ni almacenar datos de tarjeta de pago; Stripe Checkout los gestiona. |
| EARS-REG-002-1 | Ubicuo | El sistema no deberá registrar DNI ni email en logs. |

### B.3 OPS
| ID | Patrón | Criterio |
|---|---|---|
| EARS-OPS-001-1 | No deseado | Si algún test falla, entonces el pipeline no deberá desplegar. |
| EARS-OPS-002-1 | Evento | Cuando se hace push a main en GitHub y los tests pasan, el pipeline deberá desplegar staging. |
| EARS-OPS-002-2 | Evento | Cuando se crea un tag v*, el pipeline deberá esperar aprobación manual antes de producción. |
| EARS-OPS-003-1 | Evento | Cuando se lanza el workflow de seeds, el sistema deberá cargar los datos del entorno elegido. |
| EARS-OPS-004-1 | Evento | Cuando se promueve el despliegue anterior en Vercel, el sistema deberá servir la versión previa. |
| EARS-OPS-005-1 | Ubicuo | AGENTS.md deberá documentar los pasos del espejo y la comprobación `git ls-remote`. |
