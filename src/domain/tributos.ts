import { z } from "zod";
import { formatCents, positiveCentsSchema } from "./money";

/** FR-061: referencia e importe libres, desde una cuenta propia. */
export const taxPaymentInputSchema = z.object({
  tributoId: z.string().min(1),
  cuentaId: z.string().min(1),
  referencia: z.string().trim().min(1).max(50),
  importeCents: positiveCentsSchema,
});

export type ReceiptData = {
  pagoId: string;
  operacionId: string;
  emisora: string;
  ayto: string;
  referencia: string;
  importeCents: number;
  iban: string;
  fecha: Date;
};

/** FR-064: líneas del justificante. Sin DNI ni email (REG-002). Determinista: el mismo pago da el mismo texto. */
export function receiptLines(d: ReceiptData): string[] {
  return [
    "Justificante de pago de tributo",
    "",
    `Emisora: ${d.emisora}`,
    `Ayuntamiento: ${d.ayto}`,
    `Referencia: ${d.referencia}`,
    `Importe: ${formatCents(d.importeCents)}`,
    `Cuenta de cargo: ${d.iban}`,
    `Fecha: ${d.fecha.toISOString().slice(0, 16).replace("T", " ")} UTC`,
    "",
    `Operacion: ${d.operacionId}`,
    `Pago: ${d.pagoId}`,
  ];
}
