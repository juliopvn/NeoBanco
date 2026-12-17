import { z } from "zod";
import { DomainError } from "./errors";
import { isValidIbanEs } from "./iban";
import { positiveCentsSchema } from "./money";

/** BR-02, FR-013: se cierra solo con saldo 0, sin tarjetas activas y sin mandatos activos. */
export function closeBlockers(a: {
  saldoCents: number;
  activeCards: number;
  activeMandates: number;
}): string[] {
  const out: string[] = [];
  if (a.saldoCents !== 0) out.push("la cuenta tiene saldo");
  if (a.activeCards > 0) out.push("tiene tarjetas activas");
  if (a.activeMandates > 0) out.push("tiene mandatos activos");
  return out;
}

/** Paginación (03.1 §1): `size` 10 por defecto; el máximo de 100 es un [SUPUESTO] de v0.5. */
export const PAGE_SIZE_DEFAULT = 10;
export const PAGE_SIZE_MAX = 100;
export const pageSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(PAGE_SIZE_MAX).default(PAGE_SIZE_DEFAULT),
});
export type PageQuery = z.infer<typeof pageSchema>;

/** FR-022, FR-023: el destino es un IBAN ES válido (BR-09); el importe, positivo y en céntimos. */
export const transferInputSchema = z.object({
  origenId: z.string().min(1),
  ibanDestino: z
    .string()
    .transform((s) => s.replace(/\s+/g, "").toUpperCase())
    .refine(isValidIbanEs, "IBAN ES inválido"),
  importeCents: positiveCentsSchema,
});
export type TransferInput = z.infer<typeof transferInputSchema>;

export function parseOrThrow<T>(schema: z.ZodType<T>, raw: unknown): T {
  const r = schema.safeParse(raw);
  if (!r.success) {
    throw new DomainError(
      "VALIDATION_ERROR",
      r.error.issues.map((i) => `${i.path.join(".") || "valor"}: ${i.message}`).join("; "),
    );
  }
  return r.data;
}

/** Importe mínimo que acepta Stripe en euros (0,50 EUR); por debajo rechazaría la sesión de pago. */
export const MIN_DEPOSIT_CENTS = 50;

/** FR-030: depósito sobre una cuenta propia; importe entero de al menos 0,50 EUR. */
export const depositInputSchema = z.object({
  cuentaId: z.string().min(1),
  importeCents: positiveCentsSchema.min(MIN_DEPOSIT_CENTS, "el depósito mínimo es de 0,50 €"),
});

/** FR-034: retirada con destino simulado (solo cargo); sin mínimo. */
export const withdrawalInputSchema = z.object({
  cuentaId: z.string().min(1),
  importeCents: positiveCentsSchema,
});
