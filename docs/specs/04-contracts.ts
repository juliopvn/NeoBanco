/**
 * 04 — Contratos (Design by Contract) de NeoBanco. v0.2 Aprobado · Firma: JCPVN 2026-12-15 v0.2 (aprobado)
 * Contratos: money, IBAN, transiciones de préstamo, límite de tarjeta, Ledger.postOperation, Prestamos.aceptar.
 * Compilar: npx tsc --strict --noEmit --target es2022 --lib es2022 04-contracts.ts
 */

// 1. Infraestructura
export class ContractViolation extends Error {
  constructor(
    public kind: "PRE" | "POST" | "INV",
    public contract: string,
    public requirement: string,
    message: string,
  ) {
    super(`[${kind}] ${contract} (${requirement}): ${message}`);
  }
}
export function requires(cond: boolean, contract: string, req: string, msg: string): asserts cond {
  if (!cond) throw new ContractViolation("PRE", contract, req, msg); // -> 4xx
}
export function ensures(cond: boolean, contract: string, req: string, msg: string): asserts cond {
  if (!cond) throw new ContractViolation("POST", contract, req, msg); // -> 5xx
}
export function invariant(cond: boolean, contract: string, req: string, msg: string): asserts cond {
  if (!cond) throw new ContractViolation("INV", contract, req, msg); // -> 5xx
}

// 2. Tipos y constantes
export type Cents = number; // NFR-001
export type Role = "usuario" | "admin";
export type LoanState = "solicitado" | "aprobado" | "rechazado" | "aceptado" | "expirado";
export type CardType = "debito" | "credito";
export type OperationType =
  | "transferencia" | "deposito" | "retirada" | "tarjeta"
  | "domiciliacion" | "tributo" | "prestamo";
export const CURRENCY = "EUR"; // NFR-001
export const MAGIC_LINK_TTL_DEFAULT_MIN = 15; // FR-003
export const SESSION_TTL_DAYS = 7; // FR-005
export const LOAN_EXPIRY_DAYS = 7; // FR-077
export type LoanType = "personal" | "coche" | "hipoteca";
export const LOAN_TIN_PERCENT: Record<LoanType, number> = { personal: 8, coche: 6, hipoteca: 3 }; // FR-078

// 3. Puertos
export interface Movement {
  accountId: string;
  amountCents: Cents; // con signo: cargo < 0, abono > 0
}
export interface Account { id: string; state: "abierta" | "cerrada"; balanceCents: Cents }
export interface LedgerPort {
  /** Ejecuta la escritura completa en una transacción; devuelve el resultado previo si la clave ya existe. */
  runAtomic<T>(idempotencyKey: string, work: () => Promise<T>): Promise<{ result: T; replayed: boolean }>;
  getAccount(id: string): Promise<Account | null>;
  /** Actualización condicional: aplica solo si balance + delta >= 0 (FR-028). */
  applyDelta(accountId: string, delta: Cents): Promise<boolean>;
}

// 4. Funciones puras con contrato
export function isMoney(n: number): boolean {
  return Number.isSafeInteger(n); // NFR-001
}

/** FR-010, BR-09: IBAN ES de 24 caracteres con control mod-97 == 1. */
export function isValidIbanEs(iban: string): boolean {
  if (!/^ES\d{22}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  const numeric = rearranged.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rem = 0;
  for (const ch of numeric) rem = (rem * 10 + Number(ch)) % 97;
  return rem === 1;
}

/** Calcula los dígitos de control IBAN para un BBAN de 20 dígitos. */
export function ibanEs(bban20: string): string {
  requires(/^\d{20}$/.test(bban20), "ibanEs", "FR-010", "BBAN de 20 dígitos");
  const numeric = bban20 + "142800"; // ES = 14 28, control 00
  let rem = 0;
  for (const ch of numeric) rem = (rem * 10 + Number(ch)) % 97;
  const check = String(98 - rem).padStart(2, "0");
  const iban = `ES${check}${bban20}`;
  ensures(isValidIbanEs(iban), "ibanEs", "FR-010", "IBAN generado inválido");
  return iban;
}

/** BR-01: un cargo es posible si la cuenta está abierta y el saldo cubre el importe. */
export function canDebit(account: Account, amountCents: Cents): boolean {
  requires(isMoney(amountCents) && amountCents > 0, "canDebit", "NFR-001", "importe entero positivo");
  return account.state === "abierta" && account.balanceCents >= amountCents;
}

/** BR-03: compra de crédito dentro del límite. */
export function creditPurchaseAllowed(limitCents: Cents, drawnCents: Cents, amountCents: Cents): boolean {
  requires(isMoney(amountCents) && amountCents > 0, "creditPurchaseAllowed", "FR-047", "importe entero positivo");
  return drawnCents + amountCents <= limitCents;
}

/** BR-05: transiciones válidas de préstamo. */
const LOAN_TRANSITIONS: Record<LoanState, readonly LoanState[]> = {
  solicitado: ["aprobado", "rechazado"],
  aprobado: ["aceptado", "expirado"],
  rechazado: [],
  aceptado: [],
  expirado: [],
};
export function canTransitionLoan(from: LoanState, to: LoanState): boolean {
  return LOAN_TRANSITIONS[from].includes(to);
}

/** FR-003: el token vale mientras edad < TTL. */
export function tokenIsValid(ageMinutes: number, ttlMinutes: number, used: boolean): boolean {
  return !used && ageMinutes < ttlMinutes;
}

/** FR-077, BR-10: un préstamo aprobado expira cuando su edad desde la aprobación es >= 7 días. */
export function loanIsExpired(ageMs: number): boolean {
  requires(ageMs >= 0, "loanIsExpired", "FR-077", "edad no negativa");
  return ageMs >= LOAN_EXPIRY_DAYS * 24 * 60 * 60 * 1000;
}

/** FR-078, BR-11: cuadro francés informativo (cuota constante; la última ajusta el residuo). No genera movimientos. */
export function amortizationSchedule(principalCents: Cents, months: number, tinPercent: number): Cents[] {
  requires(isMoney(principalCents) && principalCents > 0, "amortizationSchedule", "NFR-001", "principal entero positivo");
  requires(Number.isInteger(months) && months > 0, "amortizationSchedule", "FR-070", "meses enteros positivos");
  const i = tinPercent / 100 / 12;
  const base = i === 0 ? principalCents / months : (principalCents * i) / (1 - Math.pow(1 + i, -months));
  const payment = Math.round(base);
  const payments: Cents[] = [];
  let balance = principalCents;
  for (let k = 1; k <= months; k++) {
    const interest = Math.round(balance * i);
    const principal = k === months ? balance : payment - interest;
    payments.push(principal + interest);
    balance -= principal;
  }
  ensures(balance === 0, "amortizationSchedule", "FR-078", "el saldo final debe ser 0");
  return payments;
}

// 5. Invariantes de agregado
/** NFR-004, FR-027: saldo = suma de movimientos y nunca negativo. */
export function assertAccountInvariants(account: Account, movementSumCents: Cents): void {
  invariant(account.balanceCents === movementSumCents, "Account", "NFR-004", "saldo != suma de movimientos");
  invariant(account.balanceCents >= 0, "Account", "FR-027", "saldo negativo");
}
/** Una operación de transferencia suma cero. */
export function assertTransferBalanced(movements: Movement[]): void {
  invariant(movements.reduce((s, m) => s + m.amountCents, 0) === 0, "Transfer", "FR-022", "cargo y abono no cuadran");
}

// 6. Servicios críticos
export class Ledger {
  constructor(private readonly port: LedgerPort) {}

  /**
   * PRE: importes enteros distintos de 0 (NFR-001); clave no vacía (FR-021).
   * POST: todos los movimientos se aplican o ninguno (NFR-002); misma clave => mismo resultado sin efecto nuevo (NFR-003).
   * POST: ninguna cuenta queda negativa (FR-027). Un rechazo no altera el estado.
   */
  async postOperation(idempotencyKey: string, movements: Movement[]): Promise<{ replayed: boolean }> {
    requires(idempotencyKey.length > 0, "Ledger.postOperation", "FR-021", "clave de idempotencia obligatoria");
    requires(movements.length > 0, "Ledger.postOperation", "FR-020", "al menos un movimiento");
    for (const m of movements) {
      requires(isMoney(m.amountCents) && m.amountCents !== 0, "Ledger.postOperation", "NFR-001", "importe entero no nulo");
    }
    const { replayed } = await this.port.runAtomic(idempotencyKey, async () => {
      for (const m of movements) {
        const acc = await this.port.getAccount(m.accountId);
        requires(acc !== null, "Ledger.postOperation", "FR-091", "cuenta inexistente");
        requires(acc.state === "abierta", "Ledger.postOperation", "FR-014", "cuenta cerrada");
        const ok = await this.port.applyDelta(m.accountId, m.amountCents);
        requires(ok, "Ledger.postOperation", "FR-027", "saldo insuficiente"); // fuerza rollback
      }
    });
    return { replayed };
  }
}

export interface LoanPort {
  state(id: string): Promise<LoanState>;
  markAccepted(id: string): Promise<void>;
  ownerOf(id: string): Promise<string>;
}
export class LoanService {
  constructor(private readonly loans: LoanPort, private readonly ledger: Ledger) {}

  /**
   * PRE: actor es el solicitante (FR-072); estado == aprobado (FR-074).
   * POST: el abono ocurre una sola vez aunque se invoque varias veces (FR-075).
   */
  async accept(loanId: string, actorId: string, destAccountId: string, amountCents: Cents): Promise<void> {
    requires((await this.loans.ownerOf(loanId)) === actorId, "LoanService.accept", "FR-072", "solo el solicitante acepta");
    const state = await this.loans.state(loanId);
    // un segundo intento llega con estado 'aceptado': se resuelve por la clave de idempotencia, sin nuevo abono
    requires(state === "aprobado" || state === "aceptado", "LoanService.accept", "FR-074", `transición inválida desde ${state}`);
    const { replayed } = await this.ledger.postOperation(`loan-accept:${loanId}`, [
      { accountId: destAccountId, amountCents },
    ]);
    if (!replayed) await this.loans.markAccepted(loanId);
  }
}
