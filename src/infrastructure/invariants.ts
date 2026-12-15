import type { Db } from "mongodb";
import { collections } from "./collections";

export type InvariantViolation = {
  accountId: string;
  saldoCents: number;
  sumaMovimientosCents: number;
  motivo: "saldo != suma de movimientos" | "saldo negativo";
};

/**
 * Invariante contable (NFR-004): saldoCents == Σ movimientos, nunca negativo, .
 * Devuelve las violaciones; vacío = el dinero cuadra.
 */
export async function verifyLedgerInvariant(db: Db): Promise<InvariantViolation[]> {
  const c = collections(db);
  const sums = new Map<string, number>();
  for await (const row of c.movimiento.aggregate<{ _id: string; suma: number }>([
    { $group: { _id: "$cuenta_id", suma: { $sum: "$importeCents" } } },
  ])) {
    sums.set(row._id, row.suma);
  }
  const violations: InvariantViolation[] = [];
  for await (const acc of c.cuenta.find({})) {
    const suma = sums.get(acc._id) ?? 0;
    const base = { accountId: acc._id, saldoCents: acc.saldoCents, sumaMovimientosCents: suma };
    if (acc.saldoCents !== suma)
      violations.push({ ...base, motivo: "saldo != suma de movimientos" });
    if (acc.saldoCents < 0) violations.push({ ...base, motivo: "saldo negativo" });
  }
  return violations;
}
