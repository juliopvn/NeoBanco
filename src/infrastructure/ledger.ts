import { MongoServerError, type ClientSession, type Db, type MongoClient } from "mongodb";
import { auditCreate, auditUpdate } from "@/domain/audit";
import { movimientoSchema, type MovimientoDoc } from "@/domain/entities";
import { DomainError } from "@/domain/errors";
import { newId } from "@/domain/ids";
import { parsePostOperationInput, requiredBalanceFor, sameLegs, type Leg } from "@/domain/ledger";
import { collections } from "./collections";

export type LedgerContext = { client: MongoClient; db: Db; now?: () => Date };
export type PostedOperation = {
  operacionId: string;
  movements: MovimientoDoc[];
  replayed: boolean;
};

const DUPLICATE_KEY = 11000;

function legsOf(movements: readonly MovimientoDoc[]): Leg[] {
  return movements.map((m) => ({ accountId: m.cuenta_id, amountCents: m.importeCents }));
}

/** Resuelve una repetición: mismo contenido => resultado original; distinto => conflicto (FR-021). */
function replay(existing: MovimientoDoc[], legs: Leg[]): PostedOperation {
  if (!sameLegs(legsOf(existing), legs)) {
    throw new DomainError(
      "IDEMPOTENCY_CONFLICT",
      "La clave de idempotencia ya se usó con otro contenido",
    );
  }
  return { operacionId: existing[0]!.operacionId, movements: existing, replayed: true };
}

async function classifyFailure(
  db: Db,
  accountId: string,
  session: ClientSession,
): Promise<DomainError> {
  const account = await collections(db).cuenta.findOne({ _id: accountId }, { session });
  if (!account) return new DomainError("NOT_FOUND", `cuenta inexistente: ${accountId}`);
  if (account.estado === "cerrada")
    return new DomainError("ACCOUNT_CLOSED", `cuenta cerrada: ${accountId}`);
  return new DomainError("INSUFFICIENT_FUNDS", `saldo insuficiente en la cuenta ${accountId}`);
}

/**
 * Único punto que crea movimientos y actualiza saldos (FR-020).
 * - Atómico: todas las patas se aplican o ninguna (transacción de Mongo; NFR-002).
 * - Idempotente: la misma clave devuelve el resultado original sin efecto nuevo (NFR-003).
 * - Nunca negativo: cada cargo es una actualización condicional `saldoCents >= importe` (FR-028).
 */
export async function postOperation(ctx: LedgerContext, raw: unknown): Promise<PostedOperation> {
  const input = parsePostOperationInput(raw);
  const c = collections(ctx.db);
  const now = (ctx.now ?? (() => new Date()))();

  const session = ctx.client.startSession();
  try {
    return await session.withTransaction(
      async () => {
        const existing = await c.movimiento
          .find({ idempotencyKey: input.idempotencyKey }, { session })
          .toArray();
        if (existing.length > 0) return replay(existing, input.legs);

        const operacionId = newId();
        const movements: MovimientoDoc[] = [];
        for (const leg of input.legs) {
          const updated = await c.cuenta.findOneAndUpdate(
            {
              _id: leg.accountId,
              estado: "abierta",
              saldoCents: { $gte: requiredBalanceFor(leg.amountCents) },
            },
            {
              $inc: { saldoCents: leg.amountCents, version: 1 },
              $set: auditUpdate(input.actor, now),
            },
            { session, returnDocument: "after" },
          );
          if (!updated) throw await classifyFailure(ctx.db, leg.accountId, session);

          movements.push(
            movimientoSchema.parse({
              _id: newId(),
              ...auditCreate(input.actor, now),
              cuenta_id: leg.accountId,
              operacionId,
              idempotencyKey: input.idempotencyKey,
              fecha: now,
              importeCents: leg.amountCents,
              ifCargo: leg.amountCents < 0,
              tipo: input.tipo,
              concepto: input.concepto,
              saldoPosteriorCents: updated.saldoCents,
            }),
          );
        }
        await c.movimiento.insertMany(movements, { session });
        return { operacionId, movements, replayed: false };
      },
      { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } },
    );
  } catch (e) {
    // Dos envíos simultáneos con la misma clave: el índice único deja pasar solo uno; el otro recibe el resultado original.
    if (
      e instanceof MongoServerError &&
      e.code === DUPLICATE_KEY &&
      e.message.includes("uq_idempotency_cuenta")
    ) {
      const existing = await c.movimiento.find({ idempotencyKey: input.idempotencyKey }).toArray();
      if (existing.length > 0) return replay(existing, input.legs);
    }
    throw e;
  } finally {
    await session.endSession();
  }
}
