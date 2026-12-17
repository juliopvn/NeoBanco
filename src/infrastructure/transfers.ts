import type { Db, MongoClient } from "mongodb";
import { assertWritable, type SessionUser } from "@/domain/auth";
import { parseOrThrow, transferInputSchema } from "@/domain/cuentas";
import { DomainError } from "@/domain/errors";
import { loadOwnedAccount } from "./auth";
import { collections } from "./collections";
import { postOperation, type PostedOperation } from "./ledger";

type Ctx = { client: MongoClient; db: Db; now?: () => Date };
export type TransferResult = PostedOperation & { kind: "interna" | "externa" };

/**
 * FR-022–FR-026. El destino es un IBAN: si es de una cuenta de NeoBanco la transferencia es interna
 * (cargo + abono vinculados por `operacionId`); si no, es externa simulada y solo se registra el cargo.
 * La clave de idempotencia se prefija con el usuario para que dos usuarios no compartan claves.
 */
export async function transfer(
  ctx: Ctx,
  user: SessionUser,
  raw: unknown,
  idempotencyKey: string,
): Promise<TransferResult> {
  assertWritable(user);
  if (!idempotencyKey?.trim()) {
    throw new DomainError("VALIDATION_ERROR", "falta la cabecera Idempotency-Key");
  }
  const input = parseOrThrow(transferInputSchema, raw);
  const origen = await loadOwnedAccount(ctx, user, input.origenId);
  if (input.ibanDestino === origen.iban) {
    throw new DomainError("SAME_ACCOUNT", "origen y destino son la misma cuenta"); // FR-025
  }
  const destino = await collections(ctx.db).cuenta.findOne({ iban: input.ibanDestino });
  const legs = [{ accountId: origen._id, amountCents: -input.importeCents }];
  if (destino) legs.push({ accountId: destino._id, amountCents: input.importeCents });

  const posted = await postOperation(ctx, {
    idempotencyKey: `${user.userId}:${idempotencyKey.trim()}`,
    tipo: "transferencia",
    concepto: destino
      ? `Transferencia ${origen.iban} → ${input.ibanDestino}`
      : `Transferencia externa a ${input.ibanDestino}`,
    actor: user.userId,
    legs,
  });
  // Solo el movimiento propio: el abono del destinatario es de otra persona.
  const own = posted.movements.filter((m) => m.cuenta_id === origen._id);
  return { ...posted, movements: own, kind: destino ? "interna" : "externa" };
}
