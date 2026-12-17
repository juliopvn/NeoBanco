import { z } from "zod";
import { DomainError } from "./errors";
import { LOAN_STATES, LOAN_TYPES } from "./entities";
import type { Cents } from "./money";

export type LoanState = (typeof LOAN_STATES)[number];
export type LoanType = (typeof LOAN_TYPES)[number];

/** FR-077: un préstamo aprobado y no aceptado expira al cumplir 7 días (UTC). */
export const LOAN_EXPIRY_DAYS = 7;
/** FR-078: TIN fijo por tipo (E2/P-02). Solo informativo. */
export const LOAN_TIN_PERCENT: Record<LoanType, number> = { personal: 8, coche: 6, hipoteca: 3 };
/** Límites de la solicitud: [SUPUESTO] de v0.9 (la spec no fijaba máximos). */
export const LOAN_MAX_MONTHS = 480;
export const LOAN_MAX_CENTS = 100_000_000; // 1.000.000 €

/** BR-05: solicitado→aprobado|rechazado; aprobado→aceptado|expirado; el resto, prohibido. */
const TRANSITIONS: Record<LoanState, readonly LoanState[]> = {
  solicitado: ["aprobado", "rechazado"],
  aprobado: ["aceptado", "expirado"],
  rechazado: [],
  aceptado: [],
  expirado: [],
};
export const canTransitionLoan = (from: LoanState, to: LoanState) => TRANSITIONS[from].includes(to);

export function invalidTransition(from: LoanState, to: LoanState): DomainError {
  return new DomainError("INVALID_TRANSITION", `un préstamo ${from} no puede pasar a ${to}`);
}

/** FR-077, BR-10: edad >= 7 días desde la aprobación ⇒ expirado. */
export function loanIsExpired(approvedAt: Date, now: Date): boolean {
  return now.getTime() - approvedAt.getTime() >= LOAN_EXPIRY_DAYS * 24 * 60 * 60 * 1000;
}
export const loanExpiryCutoff = (now: Date) =>
  new Date(now.getTime() - LOAN_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

/** FR-070. */
export const loanInputSchema = z.object({
  cuentaId: z.string().min(1),
  cantidadCents: z.number().int().min(1).max(LOAN_MAX_CENTS),
  meses: z.number().int().min(1).max(LOAN_MAX_MONTHS),
  tipo: z.enum(LOAN_TYPES),
});

/** FR-071: el rechazo exige motivo. */
export const rejectInputSchema = z.object({ motivo: z.string().trim().min(1).max(200) });

export type AmortizationRow = {
  mes: number;
  cuotaCents: Cents;
  interesesCents: Cents;
  capitalCents: Cents;
  saldoCents: Cents;
};

/**
 * FR-078, BR-11: cuadro francés informativo (cuota constante; la última cuota ajusta el residuo).
 * Mismo cálculo que `amortizationSchedule` de 04-contracts.ts. No genera movimientos.
 */
export function amortizationTable(
  principalCents: Cents,
  months: number,
  tinPercent: number,
): AmortizationRow[] {
  const i = tinPercent / 100 / 12;
  const base =
    i === 0 ? principalCents / months : (principalCents * i) / (1 - Math.pow(1 + i, -months));
  const payment = Math.round(base);
  const rows: AmortizationRow[] = [];
  let balance = principalCents;
  for (let mes = 1; mes <= months; mes++) {
    const interesesCents = Math.round(balance * i);
    const capitalCents = mes === months ? balance : payment - interesesCents;
    balance -= capitalCents;
    rows.push({
      mes,
      cuotaCents: capitalCents + interesesCents,
      interesesCents,
      capitalCents,
      saldoCents: balance,
    });
  }
  return rows;
}

export function loanSummary(principalCents: Cents, months: number, tipo: LoanType) {
  const tin = LOAN_TIN_PERCENT[tipo];
  const rows = amortizationTable(principalCents, months, tin);
  const totalCents = rows.reduce((s, r) => s + r.cuotaCents, 0);
  return {
    tinPercent: tin,
    cuotaMensualCents: rows[0]!.cuotaCents,
    totalInteresesCents: totalCents - principalCents,
    totalCents,
    rows,
  };
}

/** FR-079 [SUPUESTO] v0.9: PDF/PNG/JPEG, 4 MB (límite de cuerpo de Vercel), hasta 5 y solo en `solicitado`. */
export const DOC_MAX_BYTES = 4 * 1024 * 1024;
export const DOC_MAX_COUNT = 5;
export const DOC_TYPES = ["application/pdf", "image/png", "image/jpeg"] as const;

const SIGNATURES: Record<(typeof DOC_TYPES)[number], number[]> = {
  "application/pdf": [0x25, 0x50, 0x44, 0x46, 0x2d], // %PDF-
  "image/png": [0x89, 0x50, 0x4e, 0x47],
  "image/jpeg": [0xff, 0xd8, 0xff],
};

/** El tipo declarado debe coincidir con los primeros bytes del archivo (no se fía del nombre ni del Content-Type). */
export function validateDocument(file: {
  name: string;
  contentType: string;
  bytes: Uint8Array;
}): void {
  const type = DOC_TYPES.find((t) => t === file.contentType);
  if (!type) throw new DomainError("VALIDATION_ERROR", "solo se admiten PDF, PNG o JPEG");
  if (file.bytes.byteLength === 0)
    throw new DomainError("VALIDATION_ERROR", "el archivo está vacío");
  if (file.bytes.byteLength > DOC_MAX_BYTES)
    throw new DomainError("VALIDATION_ERROR", "el archivo supera los 4 MB");
  if (!SIGNATURES[type].every((b, k) => file.bytes[k] === b)) {
    throw new DomainError("VALIDATION_ERROR", "el contenido del archivo no coincide con su tipo");
  }
}

/** Nombre para mostrar y descargar: sin rutas, sin caracteres de control ni comillas, máx. 100. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const clean = [...base]
    .filter((c) => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127 && !'"<>:|?*'.includes(c))
    .join("")
    .trim();
  return (clean || "documento").slice(0, 100);
}
