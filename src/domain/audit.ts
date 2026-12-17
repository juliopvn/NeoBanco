import { z } from "zod";

/** Auditoría de toda entidad (FR-090). `actor` es el id del usuario o "system". */
export const auditShape = {
  createdAt: z.date(),
  createdBy: z.string().min(1),
  updatedAt: z.date(),
  updatedBy: z.string().min(1),
};

export type Audit = { createdAt: Date; createdBy: string; updatedAt: Date; updatedBy: string };

export function auditCreate(actor: string, now: Date): Audit {
  return { createdAt: now, createdBy: actor, updatedAt: now, updatedBy: actor };
}

export function auditUpdate(actor: string, now: Date): Pick<Audit, "updatedAt" | "updatedBy"> {
  return { updatedAt: now, updatedBy: actor };
}
