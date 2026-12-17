import { z } from "zod";
import { DomainError } from "./errors";
import { OPERATION_TYPES } from "./entities";
import { nonZeroCentsSchema, type Cents } from "./money";

/** Pata de una operación: movimiento con signo sobre una cuenta (cargo < 0, abono > 0). */
export const legSchema = z.object({
  accountId: z.string().min(1),
  amountCents: nonZeroCentsSchema,
});
export type Leg = { accountId: string; amountCents: Cents };

export const postOperationInputSchema = z
  .object({
    idempotencyKey: z.string().min(1).max(200), // FR-021
    tipo: z.enum(OPERATION_TYPES),
    concepto: z.string().min(1),
    actor: z.string().min(1),
    legs: z.array(legSchema).min(1), // FR-020
  })
  .refine((i) => new Set(i.legs.map((l) => l.accountId)).size === i.legs.length, {
    error: "una operación no puede tener dos patas sobre la misma cuenta",
    path: ["legs"],
  });
export type PostOperationInput = z.infer<typeof postOperationInputSchema>;

export function parsePostOperationInput(raw: unknown): PostOperationInput {
  const r = postOperationInputSchema.safeParse(raw);
  if (!r.success) {
    throw new DomainError(
      "VALIDATION_ERROR",
      r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
    );
  }
  return r.data;
}

/** Misma operación = mismo conjunto de (cuenta, importe). Lo usa la idempotencia (FR-021). */
export function sameLegs(a: readonly Leg[], b: readonly Leg[]): boolean {
  if (a.length !== b.length) return false;
  const key = (l: Leg) => `${l.accountId}:${l.amountCents}`;
  const sa = a.map(key).sort();
  const sb = b.map(key).sort();
  return sa.every((k, i) => k === sb[i]);
}

/** Mínimo saldo que debe tener la cuenta para aplicar `delta` sin quedar negativa (BR-01). */
export function requiredBalanceFor(delta: Cents): Cents {
  return delta < 0 ? -delta : 0;
}
