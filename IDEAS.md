# proyecto neobanco

## FUNCIONALIDAD

1. Queremos construir la web de un neobanco
2. Funcionalidades limitadas a:
3. Abrir cuentas, hacer transferencias
4. Crear una tarjeta asociada a una cuenta
5. Crear un mandato de domiciliacion
6. Pagar un tributo.
7. Hacer un deposito
8. Retirar fondos.
9. Solicitar un préstamo, Conceder un préstamo, Aceptar prestamo

## ARQUITECTURA
1. Mongodb con driver nativo. Validación de datos con zod.
2. Uso de mailpit para smtp local
3. Storage en rustfs (s3)
4. Telemetria con open observer
5. Nextjs 16. Diseño usando skills como frontenddesign
6. Autenticación con magic link
7. Stripe para hacer depósitos con tarjeta en una cuenta.
8. Testing unitario, integración, e2e

## MODELO DE DATOS
### ROLES
admin, usuario

### Modelo de datos
Las entidades del modelo tendrán todas un id, auditoria e integridad referencial.

1. usuario: dni, nombre, role
2. cuentas: usuario_id, iban, saldo, fecha, estado(abierta, cerrada)
3. movimientos: fecha, cuenta_id, importe, concepto, ifCargo
4. tarjetas: cuenta_id, numeroTarjeta, limite
5. tarjetaMovimientos: tarjeta_id, importe, concepto
6. domiciliaciones: cuenta_id, referenciaMandato, empresa, fecha
7. tributos: emisora, ayto
8. pagotributo: emisora, referencia, importe, fecha
9 solicitudPrestamo: fecha, cantidad, meses, tipo

Validaciones: no se puede retirar mas del saldo actual. No se puede transferir mas de la cantidad actual. No se puede gastar con la tarjeta mas del limite
