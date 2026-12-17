import { z } from "zod";
import { positiveCentsSchema } from "./money";

/** FR-050: referencia y empresa; la fecha es la de alta y la pone el sistema (v0.8). */
export const mandateInputSchema = z.object({
  cuentaId: z.string().min(1),
  referenciaMandato: z.string().trim().min(1).max(50),
  empresa: z.string().trim().min(1).max(100),
});

/** FR-053: el cargo lleva solo el importe, positivo y en céntimos. */
export const mandateChargeSchema = z.object({ importeCents: positiveCentsSchema });
