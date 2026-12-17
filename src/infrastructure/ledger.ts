import { MongoServerError, type ClientSession, type Db, type MongoClient } from "mongodb";
import { auditCreate, auditUpdate } from "@/domain/audit";
import { movimientoSchema, type MovimientoDoc } from "@/domain/entities";
import { DomainError } from "@/domain/errors";
import { newId } from "@/domain/ids";
import {
  parsePostOperationInput,
  requiredBalanceFor,
  sameLegs,
  type Leg,
  type PostOperationInput,
} from "@/domain/ledger";
import { collections } from "./collections";
import { logOperation } from "./observability/logger";
import { traced } from "./observability/trace";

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
 * Aplica una operación dentro de una transacción ya abierta (`session`). Es el cuerpo de `postOperation`;
 * los servicios que deben mover dinero Y escribir otra cosa de forma atómica (tarjetas) lo llaman dentro de su
 * propia transacción. No abre ni cierra transacciones.
 */
export async function applyOperation(
  ctx: LedgerContext,
  input: PostOperationInput,
  session: ClientSession,
): Promise<PostedOperation> {
  const c = collections(ctx.db);
  const now = (ctx.now ?? (() => new Date()))();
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
}

export const TX_OPTIONS = {
  readConcern: { level: "snapshot" },
  writeConcern: { w: "majority" },
} as const;

/** Dos envíos simultáneos con la misma clave: el índice único deja pasar solo uno; el otro recibe el resultado original. */
export async function recoverDuplicate(
  ctx: LedgerContext,
  e: unknown,
  input: PostOperationInput,
): Promise<PostedOperation | null> {
  if (
    e instanceof MongoServerError &&
    e.code === DUPLICATE_KEY &&
    e.message.includes("uq_idempotency_cuenta")
  ) {
    const existing = await collections(ctx.db)
      .movimiento.find({ idempotencyKey: input.idempotencyKey })
      .toArray();
    if (existing.length > 0) return replay(existing, input.legs);
  }
  return null;
}

/**
 * Único punto que crea movimientos y actualiza saldos (FR-020).
 * - Atómico: todas las patas se aplican o ninguna (transacción de Mongo; NFR-002).
 * - Idempotente: la misma clave devuelve el resultado original sin efecto nuevo (NFR-003).
 * - Nunca negativo: cada cargo es una actualización condicional `saldoCents >= importe` (FR-028).
 */
/** Una línea de log por operación confirmada: se llama después del commit, nunca dentro de la transacción. */
export function logPosted(tipo: string, posted: PostedOperation): void {
  if (posted.replayed) return;
  const credits = posted.movements
    .filter((m) => m.importeCents > 0)
    .reduce((s, m) => s + m.importeCents, 0);
  const debits = posted.movements
    .filter((m) => m.importeCents < 0)
    .reduce((s, m) => s - m.importeCents, 0);
  logOperation({
    operacionId: posted.operacionId,
    tipo,
    importeCents: Math.max(credits, debits),
    patas: posted.movements.length,
  });
}

export async function postOperation(ctx: LedgerContext, raw: unknown): Promise<PostedOperation> {
  const input = parsePostOperationInput(raw);
  return traced(
    "ledger.postOperation",
    { "operacion.tipo": input.tipo, "operacion.patas": input.legs.length },
    async () => {
      const session = ctx.client.startSession();
      try {
        const posted = await session.withTransaction(
          () => applyOperation(ctx, input, session),
          TX_OPTIONS,
        );
        logPosted(input.tipo, posted);
        return posted;
      } catch (e) {
        const recovered = await recoverDuplicate(ctx, e, input);
        if (recovered) return recovered;
        throw e;
      } finally {
        await session.endSession();
      }
    },
  );
}
