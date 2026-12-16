import type { Db, MongoClient } from "mongodb";
import { auditCreate, auditUpdate } from "@/domain/audit";
import { assertWritable, type SessionUser } from "@/domain/auth";
import { parseOrThrow } from "@/domain/cuentas";
import type { CuentaDoc, PagoTributoDoc, TributoDoc } from "@/domain/entities";
import { DomainError } from "@/domain/errors";
import { newId } from "@/domain/ids";
import { taxPaymentInputSchema, type ReceiptData } from "@/domain/tributos";
import { loadOwnedAccount } from "./auth";
import { collections } from "./collections";
import { applyOperation, TX_OPTIONS } from "./ledger";
import { log, logOperation } from "./observability/logger";
import { buildReceiptPdf } from "./receipt";
import type { ObjectStorage } from "./storage";

type Ctx = { client: MongoClient; db: Db; now?: () => Date };
const nowOf = (ctx: Ctx) => (ctx.now ?? (() => new Date()))();

const receiptKey = (pagoId: string) => `justificantes/${pagoId}.pdf`;

/** FR-060: catálogo de tributos (emisora y ayuntamiento). */
export async function listTributos(ctx: Ctx): Promise<TributoDoc[]> {
  return collections(ctx.db).tributo.find({}).sort({ ayto: 1, emisora: 1, _id: 1 }).toArray();
}

/** Alta idempotente de un tributo del catálogo (la usa el seed; la app solo lista). Único por emisora y ayuntamiento. */
export async function upsertTributo(
  ctx: Ctx,
  data: { emisora: string; ayto: string },
): Promise<TributoDoc> {
  const now = nowOf(ctx);
  const doc = await collections(ctx.db).tributo.findOneAndUpdate(
    { emisora: data.emisora, ayto: data.ayto },
    { $setOnInsert: { _id: newId(), ...auditCreate("seed", now), ...data } },
    { upsert: true, returnDocument: "after" },
  );
  return doc!;
}

/** FR-062: pagos propios con la cuenta con la que se pagó. */
export async function listPayments(ctx: Ctx, user: SessionUser) {
  const cuentas = await collections(ctx.db).cuenta.find({ usuario_id: user.userId }).toArray();
  const ibanOf = new Map(cuentas.map((c) => [c._id, c.iban]));
  const pagos = await collections(ctx.db)
    .pagoTributo.find({ cuenta_id: { $in: cuentas.map((c) => c._id) } })
    .sort({ createdAt: -1, _id: -1 })
    .toArray();
  return pagos.map((pago) => ({ pago, iban: ibanOf.get(pago.cuenta_id)! }));
}

async function receiptData(
  ctx: Ctx,
  pago: PagoTributoDoc,
  cuenta: CuentaDoc,
): Promise<ReceiptData> {
  const c = collections(ctx.db);
  const [tributo, mov] = await Promise.all([
    c.tributo.findOne({ _id: pago.tributo_id }),
    c.movimiento.findOne({ _id: pago.movimiento_id }),
  ]);
  return {
    pagoId: pago._id,
    operacionId: mov?.operacionId ?? "-",
    emisora: pago.emisora,
    ayto: tributo?.ayto ?? "-",
    referencia: pago.referencia,
    importeCents: pago.importeCents,
    iban: cuenta.iban,
    fecha: pago.fecha,
  };
}

/** Genera el PDF y lo sube; si el almacenamiento falla, devuelve el PDF igualmente y no marca la clave (F-07). */
async function buildAndStore(
  ctx: Ctx,
  storage: ObjectStorage,
  pago: PagoTributoDoc,
  cuenta: CuentaDoc,
) {
  const bytes = await buildReceiptPdf(await receiptData(ctx, pago, cuenta));
  let key: string | undefined;
  try {
    await storage.put(receiptKey(pago._id), bytes, "application/pdf");
    key = receiptKey(pago._id);
    await collections(ctx.db).pagoTributo.updateOne(
      { _id: pago._id },
      { $set: { justificanteKey: key, ...auditUpdate("system", nowOf(ctx)) } },
    );
  } catch (e) {
    key = undefined;
    log("warn", "no se pudo guardar el justificante; se regenerará al pedirlo", {
      pagoId: pago._id,
      error: (e as Error).name,
    });
  }
  return { bytes, key };
}

/**
 * FR-061–FR-064. El cargo y el pago se escriben en una sola transacción (idempotente por usuario y clave);
 * el justificante se genera después y, si el almacenamiento falla, el pago se mantiene (F-07).
 */
export async function payTributo(
  ctx: Ctx,
  storage: ObjectStorage,
  user: SessionUser,
  raw: unknown,
  idempotencyKey: string,
): Promise<{ pago: PagoTributoDoc; iban: string; replayed: boolean }> {
  assertWritable(user);
  if (!idempotencyKey?.trim())
    throw new DomainError("VALIDATION_ERROR", "falta la cabecera Idempotency-Key");
  const input = parseOrThrow(taxPaymentInputSchema, raw);
  const cuenta = await loadOwnedAccount(ctx, user, input.cuentaId);
  const c = collections(ctx.db);
  const tributo = await c.tributo.findOne({ _id: input.tributoId });
  if (!tributo) throw new DomainError("NOT_FOUND", "tributo no encontrado");

  const session = ctx.client.startSession();
  let pago: PagoTributoDoc;
  let replayed = false;
  let operacionId: string | undefined;
  try {
    pago = await session.withTransaction(async () => {
      const posted = await applyOperation(
        ctx,
        {
          idempotencyKey: `tributo:${user.userId}:${idempotencyKey.trim()}`,
          tipo: "tributo",
          concepto: `Pago de tributo ${tributo.emisora} (${tributo.ayto}) ref. ${input.referencia}`,
          actor: user.userId,
          legs: [{ accountId: cuenta._id, amountCents: -input.importeCents }],
        },
        session,
      );
      const movimiento = posted.movements[0]!;
      operacionId = posted.operacionId;
      if (posted.replayed) {
        replayed = true;
        const prior = await c.pagoTributo.findOne({ movimiento_id: movimiento._id }, { session });
        if (!prior)
          throw new DomainError(
            "IDEMPOTENCY_CONFLICT",
            "La clave de idempotencia ya se usó con otro contenido",
          );
        if (prior.tributo_id !== tributo._id || prior.referencia !== input.referencia) {
          throw new DomainError(
            "IDEMPOTENCY_CONFLICT",
            "La clave de idempotencia ya se usó con otro contenido",
          );
        }
        return prior;
      }
      const doc: PagoTributoDoc = {
        _id: newId(),
        ...auditCreate(user.userId, nowOf(ctx)),
        tributo_id: tributo._id,
        cuenta_id: cuenta._id,
        emisora: tributo.emisora,
        referencia: input.referencia,
        importeCents: input.importeCents,
        fecha: nowOf(ctx),
        movimiento_id: movimiento._id,
      };
      await c.pagoTributo.insertOne(doc, { session });
      return doc;
    }, TX_OPTIONS);
  } finally {
    await session.endSession();
  }
  if (!replayed && operacionId)
    logOperation({ operacionId, tipo: "tributo", importeCents: pago.importeCents, patas: 1 });
  if (!pago.justificanteKey) {
    const stored = await buildAndStore(ctx, storage, pago, cuenta);
    if (stored.key) pago = { ...pago, justificanteKey: stored.key };
  }
  return { pago, iban: cuenta.iban, replayed };
}

/** FR-064, FR-065: solo el dueño. Si el justificante no está guardado (o no se puede leer) se regenera y se intenta guardar. */
export async function getReceipt(
  ctx: Ctx,
  storage: ObjectStorage,
  user: SessionUser,
  pagoId: string,
): Promise<{ bytes: Uint8Array; filename: string }> {
  const pago = await collections(ctx.db).pagoTributo.findOne({ _id: pagoId });
  if (!pago) throw new DomainError("NOT_FOUND", "pago no encontrado");
  const cuenta = await loadOwnedAccount(ctx, user, pago.cuenta_id); // ajeno: NOT_FOUND
  const filename = `justificante-${pago._id}.pdf`;
  if (pago.justificanteKey) {
    try {
      return { bytes: await storage.get(pago.justificanteKey), filename };
    } catch (e) {
      log("warn", "no se pudo leer el justificante; se regenera", {
        pagoId,
        error: (e as Error).name,
      });
    }
  }
  return { bytes: (await buildAndStore(ctx, storage, pago, cuenta)).bytes, filename };
}
