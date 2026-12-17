import { MongoServerError, type Db, type MongoClient } from "mongodb";
import { auditCreate, auditUpdate } from "@/domain/audit";
import { assertWritable, type SessionUser } from "@/domain/auth";
import { parseOrThrow } from "@/domain/cuentas";
import type { DomiciliacionDoc } from "@/domain/entities";
import { DomainError } from "@/domain/errors";
import { newId } from "@/domain/ids";
import { mandateChargeSchema, mandateInputSchema } from "@/domain/mandatos";
import { loadOwnedAccount } from "./auth";
import { collections } from "./collections";
import { logOperation } from "./observability/logger";
import { applyOperation, recoverDuplicate, TX_OPTIONS, type PostedOperation } from "./ledger";

type Ctx = { client: MongoClient; db: Db; now?: () => Date };
const nowOf = (ctx: Ctx) => (ctx.now ?? (() => new Date()))();

/** FR-050: mandato activo sobre una cuenta propia y abierta. La fecha es la de alta. */
export async function createMandate(
  ctx: Ctx,
  user: SessionUser,
  raw: unknown,
): Promise<DomiciliacionDoc> {
  assertWritable(user);
  const input = parseOrThrow(mandateInputSchema, raw);
  const cuenta = await loadOwnedAccount(ctx, user, input.cuentaId);
  if (cuenta.estado !== "abierta")
    throw new DomainError("ACCOUNT_CLOSED", "la cuenta está cerrada");
  const now = nowOf(ctx);
  const doc: DomiciliacionDoc = {
    _id: newId(),
    ...auditCreate(user.userId, now),
    cuenta_id: cuenta._id,
    referenciaMandato: input.referenciaMandato,
    empresa: input.empresa,
    fecha: now,
    estado: "activa",
    version: 1,
  };
  try {
    await collections(ctx.db).domiciliacion.insertOne(doc);
  } catch (e) {
    if (e instanceof MongoServerError && e.code === 11000) {
      throw new DomainError("VALIDATION_ERROR", "la referencia del mandato ya existe");
    }
    throw e;
  }
  return doc;
}

/** FR-051: mandatos propios, cada uno con el IBAN de su cuenta. */
export async function listMandates(ctx: Ctx, user: SessionUser) {
  const cuentas = await collections(ctx.db).cuenta.find({ usuario_id: user.userId }).toArray();
  const ibanOf = new Map(cuentas.map((c) => [c._id, c.iban]));
  const mandatos = await collections(ctx.db)
    .domiciliacion.find({ cuenta_id: { $in: cuentas.map((c) => c._id) } })
    .sort({ createdAt: 1, _id: 1 })
    .toArray();
  return mandatos.map((m) => ({ mandato: m, iban: ibanOf.get(m.cuenta_id)! }));
}

async function loadOwnedMandate(ctx: Ctx, user: SessionUser, id: string) {
  const mandato = await collections(ctx.db).domiciliacion.findOne({ _id: id });
  if (!mandato) throw new DomainError("NOT_FOUND", "mandato no encontrado");
  await loadOwnedAccount(ctx, user, mandato.cuenta_id); // NOT_FOUND si la cuenta es ajena
  return mandato;
}

/** FR-052: cancelar un mandato activo. Cancelarlo dos veces es una transición inválida. */
export async function cancelMandate(
  ctx: Ctx,
  user: SessionUser,
  id: string,
): Promise<DomiciliacionDoc> {
  assertWritable(user);
  const mandato = await loadOwnedMandate(ctx, user, id);
  const done = await collections(ctx.db).domiciliacion.findOneAndUpdate(
    { _id: mandato._id, estado: "activa" },
    {
      $set: { estado: "cancelada", ...auditUpdate(user.userId, nowOf(ctx)) },
      $inc: { version: 1 },
    },
    { returnDocument: "after" },
  );
  if (!done) throw new DomainError("INVALID_TRANSITION", "el mandato ya está cancelado");
  return done;
}

export type MandateChargeResult = {
  operacionId: string;
  movimiento: PostedOperation["movements"][number];
  replayed: boolean;
};

/**
 * FR-053–FR-055. Solo el admin emite cargos, contra un mandato activo, con `Idempotency-Key`.
 * El cargo y la comprobación de que el mandato sigue activo van en una transacción que escribe el propio
 * mandato: un cargo y una cancelación simultáneos no pueden cruzarse (el cargo nunca se aplica a un mandato ya cancelado).
 */
export async function chargeMandate(
  ctx: Ctx,
  admin: SessionUser,
  mandatoId: string,
  raw: unknown,
  idempotencyKey: string,
): Promise<MandateChargeResult> {
  assertWritable(admin);
  if (admin.role !== "admin") throw new DomainError("FORBIDDEN", "solo el admin emite cargos");
  if (!idempotencyKey?.trim())
    throw new DomainError("VALIDATION_ERROR", "falta la cabecera Idempotency-Key");
  const input = parseOrThrow(mandateChargeSchema, raw);
  const c = collections(ctx.db);
  const mandato = await c.domiciliacion.findOne({ _id: mandatoId });
  if (!mandato) throw new DomainError("NOT_FOUND", "mandato no encontrado");

  const op = {
    idempotencyKey: `domiciliacion:${mandato._id}:${admin.userId}:${idempotencyKey.trim()}`,
    tipo: "domiciliacion" as const,
    concepto: `Domiciliación ${mandato.empresa} (${mandato.referenciaMandato})`,
    actor: admin.userId,
    legs: [{ accountId: mandato.cuenta_id, amountCents: -input.importeCents }],
  };
  const session = ctx.client.startSession();
  try {
    const result = await session.withTransaction(async (): Promise<MandateChargeResult> => {
      const prior = await c.movimiento
        .find({ idempotencyKey: op.idempotencyKey }, { session })
        .toArray();
      if (prior.length === 0) {
        const touched = await c.domiciliacion.findOneAndUpdate(
          { _id: mandato._id, estado: "activa" },
          { $set: auditUpdate(admin.userId, nowOf(ctx)), $inc: { version: 1 } },
          { session },
        );
        if (!touched) throw new DomainError("MANDATE_CANCELLED", "el mandato no está activo");
      }
      const posted = await applyOperation(ctx, op, session);
      return {
        operacionId: posted.operacionId,
        movimiento: posted.movements[0]!,
        replayed: posted.replayed,
      };
    }, TX_OPTIONS);
    if (!result.replayed)
      logOperation({
        operacionId: result.operacionId,
        tipo: "domiciliacion",
        importeCents: -result.movimiento.importeCents,
        patas: 1,
      });
    return result;
  } catch (e) {
    const recovered = await recoverDuplicate(ctx, e, { ...op, legs: op.legs });
    if (recovered) {
      return {
        operacionId: recovered.operacionId,
        movimiento: recovered.movements[0]!,
        replayed: true,
      };
    }
    throw e;
  } finally {
    await session.endSession();
  }
}
