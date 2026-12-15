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

/** Formato de pantalla con aritmética entera (sin flotantes): 123456 → "1.234,56 €". */
export function formatCents(cents: Cents): string {
  if (!isCents(cents)) throw new RangeError(`importe no entero: ${cents}`);
  const abs = Math.abs(cents);
  const euros = String(Math.trunc(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const dec = String(abs % 100).padStart(2, "0");
  return `${cents < 0 ? "-" : ""}${euros},${dec} €`;
}

/** Importe escrito por una persona ("25", "25,5", "25.50") a céntimos, sin flotantes. null si no es válido. */
export function parseEurosToCents(input: string): Cents | null {
  const m = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(input.trim());
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || "0");
}
