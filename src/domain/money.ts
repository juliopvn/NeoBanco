import { z } from "zod";

/** Dinero: entero de céntimos, moneda única EUR (NFR-001). Nunca coma flotante. */
export type Cents = number;
export const CURRENCY = "EUR";

export const amountCentsSchema = z.number().int();
export const positiveCentsSchema = amountCentsSchema.positive();
export const nonNegativeCentsSchema = amountCentsSchema.nonnegative();
export const nonZeroCentsSchema = amountCentsSchema.refine((n) => n !== 0, {
  error: "el importe no puede ser 0",
});

export function isCents(n: unknown): n is Cents {
  return typeof n === "number" && Number.isSafeInteger(n);
}

/** Suma segura: falla si el resultado deja de ser un entero seguro. */
export function sumCents(values: readonly Cents[]): Cents {
  let total = 0;
  for (const v of values) {
    if (!isCents(v)) throw new RangeError(`importe no entero: ${v}`);
    total += v;
    if (!Number.isSafeInteger(total)) throw new RangeError("desbordamiento de importes");
  }
  return total;
}
