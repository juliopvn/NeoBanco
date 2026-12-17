import { z } from "zod";
import { auditShape } from "./audit";
import { isValidIbanEs } from "./iban";
import { nonNegativeCentsSchema, nonZeroCentsSchema, positiveCentsSchema } from "./money";

const id = z.string().min(1);
const base = { _id: id, ...auditShape };

export const ROLES = ["admin", "usuario"] as const;
export const OPERATION_TYPES = [
  "transferencia",
  "deposito",
  "retirada",
  "tarjeta",
  "domiciliacion",
  "tributo",
  "prestamo",
] as const;
export const LOAN_TYPES = ["personal", "coche", "hipoteca"] as const;
export const LOAN_STATES = ["solicitado", "aprobado", "rechazado", "aceptado", "expirado"] as const;

/** El DNI es obligatorio para los clientes (`usuario`) y opcional para el `admin` (v0.4). */
export const usuarioSchema = z
  .object({
    ...base,
    dni: z
      .string()
      .regex(/^\d{8}[A-Z]$/, "DNI inválido")
      .optional(),
    nombre: z.string().min(1),
    email: z.email(),
    role: z.enum(ROLES),
  })
  .refine((u) => u.role === "admin" || u.dni !== undefined, {
    path: ["dni"],
    message: "el DNI es obligatorio para los usuarios",
  });

export const cuentaSchema = z.object({
  ...base,
  usuario_id: id,
  iban: z.string().refine(isValidIbanEs, "IBAN ES inválido"),
  saldoCents: nonNegativeCentsSchema, // FR-027: nunca negativo
  fecha: z.date(),
  estado: z.enum(["abierta", "cerrada"]),
  version: z.number().int().nonnegative(),
});

export const movimientoSchema = z
  .object({
    ...base,
    cuenta_id: id,
    operacionId: id,
    idempotencyKey: z.string().min(1),
    fecha: z.date(),
    importeCents: nonZeroCentsSchema, // con signo: cargo < 0, abono > 0
    ifCargo: z.boolean(),
    tipo: z.enum(OPERATION_TYPES),
    concepto: z.string().min(1),
    saldoPosteriorCents: nonNegativeCentsSchema,
  })
  .refine((m) => m.ifCargo === m.importeCents < 0, {
    error: "ifCargo debe coincidir con el signo del importe",
  });

export const tarjetaSchema = z.object({
  ...base,
  cuenta_id: id,
  tipo: z.enum(["debito", "credito"]),
  last4: z.string().regex(/^\d{4}$/),
  limiteCents: positiveCentsSchema,
  estado: z.enum(["activa", "cancelada"]),
  /** v0.7: contador de concurrencia; cada operación sobre la tarjeta lo incrementa (serializa compras, liquidación y cancelación). */
  version: z.number().int().nonnegative().optional(),
});

export const tarjetaMovimientoSchema = z.object({
  ...base,
  tarjeta_id: id,
  idempotencyKey: z.string().min(1), // v0.7: compra idempotente (03.1 §1)
  importeCents: positiveCentsSchema,
  concepto: z.string().min(1),
  fecha: z.date(),
  movimiento_id: id.optional(),
});

export const domiciliacionSchema = z.object({
  ...base,
  cuenta_id: id,
  referenciaMandato: z.string().min(1),
  empresa: z.string().min(1),
  fecha: z.date(),
  estado: z.enum(["activa", "cancelada"]),
  /** v0.8: contador de concurrencia; el cargo y la cancelación lo incrementan para serializarse. */
  version: z.number().int().nonnegative().optional(),
});

export const tributoSchema = z.object({
  ...base,
  emisora: z.string().min(1),
  ayto: z.string().min(1),
});

export const pagoTributoSchema = z.object({
  ...base,
  tributo_id: id,
  cuenta_id: id,
  emisora: z.string().min(1),
  referencia: z.string().min(1),
  importeCents: positiveCentsSchema,
  fecha: z.date(),
  movimiento_id: id,
  justificanteKey: z.string().min(1).optional(),
});

export const loanDocumentSchema = z.object({
  id: id,
  key: z.string().min(1),
  nombre: z.string().min(1),
  contentType: z.string().min(1),
  sizeBytes: z.number().int().positive(),
});

export const solicitudPrestamoSchema = z.object({
  ...base,
  usuario_id: id,
  cuenta_id: id,
  fecha: z.date(),
  cantidadCents: positiveCentsSchema,
  meses: z.number().int().positive(),
  tipo: z.enum(LOAN_TYPES),
  estado: z.enum(LOAN_STATES),
  validadoPor: id.optional(),
  motivoRechazo: z.string().min(1).optional(),
  fechaAprobacion: z.date().optional(),
  fechaRechazo: z.date().optional(),
  fechaAceptacion: z.date().optional(),
  fechaExpiracion: z.date().optional(),
  /** v0.9: documentos adjuntos (FR-079), guardados en S3 con clave propia. */
  documentos: z.array(loanDocumentSchema).optional(),
});

export const depositoStripeSchema = z.object({
  ...base,
  cuenta_id: id,
  sessionId: z.string().min(1),
  paymentIntentId: z.string().min(1).optional(),
  importeCents: positiveCentsSchema,
  estado: z.enum(["pendiente", "completado", "fallido"]),
  movimiento_id: id.optional(),
});

export const magicLinkTokenSchema = z.object({
  ...base,
  usuario_id: id,
  tokenHash: z.string().min(1),
  expiraEn: z.date(),
  usadoEn: z.date().optional(),
});

export const auditoriaImpersonacionSchema = z.object({
  ...base,
  admin_id: id,
  usuario_id: id,
  inicio: z.date(),
  fin: z.date().optional(),
  acciones: z.array(z.string()),
});

export type UsuarioDoc = z.infer<typeof usuarioSchema>;
export type CuentaDoc = z.infer<typeof cuentaSchema>;
export type MovimientoDoc = z.infer<typeof movimientoSchema>;
export type TarjetaDoc = z.infer<typeof tarjetaSchema>;
export type TarjetaMovimientoDoc = z.infer<typeof tarjetaMovimientoSchema>;
export type DomiciliacionDoc = z.infer<typeof domiciliacionSchema>;
export type TributoDoc = z.infer<typeof tributoSchema>;
export type PagoTributoDoc = z.infer<typeof pagoTributoSchema>;
export type SolicitudPrestamoDoc = z.infer<typeof solicitudPrestamoSchema>;
export type DepositoStripeDoc = z.infer<typeof depositoStripeSchema>;
export type MagicLinkTokenDoc = z.infer<typeof magicLinkTokenSchema>;
export type AuditoriaImpersonacionDoc = z.infer<typeof auditoriaImpersonacionSchema>;
