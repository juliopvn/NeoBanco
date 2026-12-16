import type { Db, MongoClient } from "mongodb";
import { assertWritable, type SessionUser } from "@/domain/auth";
import { parseOrThrow, withdrawalInputSchema } from "@/domain/cuentas";
import { DomainError } from "@/domain/errors";
import { loadOwnedAccount } from "./auth";
import { postOperation } from "./ledger";

type Ctx = { client: MongoClient; db: Db; now?: () => Date };

/** FR-034–FR-036: retirada con destino simulado (solo cargo). Idempotente por usuario y clave. */
export async function withdraw(ctx: Ctx, user: SessionUser, raw: unknown, idempotencyKey: string) {
  assertWritable(user);
  if (!idempotencyKey?.trim()) {
    throw new DomainError("VALIDATION_ERROR", "falta la cabecera Idempotency-Key");
  }
  const input = parseOrThrow(withdrawalInputSchema, raw);
  const cuenta = await loadOwnedAccount(ctx, user, input.cuentaId);
  const posted = await postOperation(ctx, {
    idempotencyKey: `${user.userId}:${idempotencyKey.trim()}`,
    tipo: "retirada",
    concepto: "Retirada de fondos (destino simulado)",
    actor: user.userId,
    legs: [{ accountId: cuenta._id, amountCents: -input.importeCents }],
  });
  return posted;
}
