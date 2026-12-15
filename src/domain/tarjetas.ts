import { randomInt } from "node:crypto";
import { z } from "zod";
import { positiveCentsSchema } from "./money";

/** FR-040, FR-042: tipo y límite obligatorios; el límite es un entero positivo de céntimos. */
export const cardInputSchema = z.object({
  cuentaId: z.string().min(1),
  tipo: z.enum(["debito", "credito"]),
  limiteCents: positiveCentsSchema,
});

/** FR-043: compra simulada con un concepto (el comercio) y un importe. */
export const purchaseInputSchema = z.object({
  concepto: z.string().trim().min(1).max(100),
  importeCents: positiveCentsSchema,
});

/** BR-03 / BR-04: la compra cabe si lo ya consumido más el importe no supera el límite. */
export function withinLimit(limitCents: number, usedCents: number, amountCents: number): boolean {
  return usedCents + amountCents <= limitCents;
}

/** FR-044: el "día" del límite de débito es el día natural UTC. */
export function utcDayStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** FR-041: solo se conservan los últimos 4 dígitos; el número completo no se genera ni se guarda. */
export function generateLast4(): string {
  return String(randomInt(0, 10000)).padStart(4, "0");
}

export const maskCard = (last4: string) => `•••• ${last4}`;
