import type { ClientSession, Db, MongoClient } from "mongodb";
import { auditCreate, auditUpdate } from "@/domain/audit";
import { assertWritable, type SessionUser } from "@/domain/auth";
import { pageSchema, parseOrThrow } from "@/domain/cuentas";
import type { CuentaDoc, TarjetaDoc, TarjetaMovimientoDoc } from "@/domain/entities";
import { DomainError } from "@/domain/errors";
import { newId } from "@/domain/ids";
import {
  cardInputSchema,
  generateLast4,
  maskCard,
  purchaseInputSchema,
  utcDayStart,
  withinLimit,
} from "@/domain/tarjetas";
import { loadOwnedAccount } from "./auth";
import { collections } from "./collections";
import { applyOperation, TX_OPTIONS, type PostedOperation } from "./ledger";
import { logOperation } from "./observability/logger";

type Ctx = { client: MongoClient; db: Db; now?: () => Date };
const nowOf = (ctx: Ctx) => (ctx.now ?? (() => new Date()))();

/** Idempotency-Key obligatoria (03.1 §1) y aislada por usuario. */
function scopedKey(user: SessionUser, key: string): string {
  if (!key?.trim()) throw new DomainError("VALIDATION_ERROR", "falta la cabecera Idempotency-Key");
  return `${user.userId}:${key.trim()}`;
}

/** FR-040: crea una tarjeta de débito o crédito sobre una cuenta propia y abierta. */
export async function createCard(ctx: Ctx, user: SessionUser, raw: unknown): Promise<TarjetaDoc> {
  assertWritable(user);
  const input = parseOrThrow(cardInputSchema, raw);
  const cuenta = await loadOwnedAccount(ctx, user, input.cuentaId);
  if (cuenta.estado !== "abierta")
    throw new DomainError("ACCOUNT_CLOSED", "la cuenta está cerrada");
  const doc: TarjetaDoc = {
    _id: newId(),
    ...auditCreate(user.userId, nowOf(ctx)),
    cuenta_id: cuenta._id,
    tipo: input.tipo,
    last4: generateLast4(),
    limiteCents: input.limiteCents,
    estado: "activa",
    version: 1,
  };
  await collections(ctx.db).tarjeta.insertOne(doc);
  return doc;
}

/** La tarjeta solo existe para quien es dueño de su cuenta; si no, NOT_FOUND. */
export async function loadOwnedCard(
  ctx: Ctx,
  user: SessionUser,
  tarjetaId: string,
): Promise<{ tarjeta: TarjetaDoc; cuenta: CuentaDoc }> {
  const tarjeta = await collections(ctx.db).tarjeta.findOne({ _id: tarjetaId });
  if (!tarjeta) throw new DomainError("NOT_FOUND", "tarjeta no encontrada");
  const cuenta = await loadOwnedAccount(ctx, user, tarjeta.cuenta_id);
  return { tarjeta, cuenta };
}

/** Crédito dispuesto = suma de las compras todavía sin liquidar (sin `movimiento_id`). */
export async function drawnCredit(
  db: Db,
  tarjetaId: string,
  session?: ClientSession,
): Promise<number> {
  const [r] = await collections(db)
    .tarjetaMovimiento.aggregate<{ total: number }>(
      [
        { $match: { tarjeta_id: tarjetaId, movimiento_id: { $exists: false } } },
        { $group: { _id: null, total: { $sum: "$importeCents" } } },
      ],
      { session },
    )
    .toArray();
  return r?.total ?? 0;
}

/** Gasto del día UTC de una tarjeta de débito (FR-044). */
export async function spentToday(
  db: Db,
  tarjetaId: string,
  now: Date,
  session?: ClientSession,
): Promise<number> {
  const [r] = await collections(db)
    .tarjetaMovimiento.aggregate<{ total: number }>(
      [
        { $match: { tarjeta_id: tarjetaId, fecha: { $gte: utcDayStart(now) } } },
        { $group: { _id: null, total: { $sum: "$importeCents" } } },
      ],
      { session },
    )
    .toArray();
  return r?.total ?? 0;
}

/** FR-040–042: tarjetas propias, enmascaradas, con su consumo (dispuesto en crédito, gastado hoy en débito). */
export async function listCards(ctx: Ctx, user: SessionUser) {
  const cuentas = await collections(ctx.db).cuenta.find({ usuario_id: user.userId }).toArray();
  const tarjetas = await collections(ctx.db)
    .tarjeta.find({ cuenta_id: { $in: cuentas.map((c) => c._id) } })
    .sort({ createdAt: 1, _id: 1 })
    .toArray();
  const now = nowOf(ctx);
  return Promise.all(
    tarjetas.map(async (t) => ({
      tarjeta: t,
      consumoCents:
        t.tipo === "credito"
          ? await drawnCredit(ctx.db, t._id)
          : await spentToday(ctx.db, t._id, now),
    })),
  );
}

/**
 * Serializa las operaciones sobre una misma tarjeta: tocar su documento dentro de la transacción provoca un
 * conflicto de escritura con cualquier otra transacción concurrente, que se reintenta y ve el resultado de la primera.
 * Falla si la tarjeta ya no está activa.
 */
async function lockActiveCard(ctx: Ctx, tarjetaId: string, actor: string, session: ClientSession) {
  const locked = await collections(ctx.db).tarjeta.findOneAndUpdate(
    { _id: tarjetaId, estado: "activa" },
    // `$inc` garantiza una escritura real aunque dos operaciones caigan en el mismo milisegundo (un `$set` idéntico no escribe).
    { $set: auditUpdate(actor, nowOf(ctx)), $inc: { version: 1 } },
    { session, returnDocument: "after" },
  );
  if (!locked) throw new DomainError("INVALID_TRANSITION", "la tarjeta está cancelada");
  return locked;
}

export type PurchaseResult = {
  movimiento: TarjetaMovimientoDoc;
  cuentaMovimiento?: PostedOperation["movements"][number];
  replayed: boolean;
};

/**
 * FR-043–FR-048. Débito: carga la cuenta al instante (libro) si cabe en el límite diario y hay saldo (BR-04, BR-01).
 * Crédito: acumula hasta el límite sin tocar la cuenta (BR-03). Todo en una transacción; idempotente por usuario y clave.
 */
export async function purchase(
  ctx: Ctx,
  user: SessionUser,
  tarjetaId: string,
  raw: unknown,
  idempotencyKey: string,
): Promise<PurchaseResult> {
  assertWritable(user);
  const key = scopedKey(user, idempotencyKey);
  const input = parseOrThrow(purchaseInputSchema, raw);
  const { tarjeta: card } = await loadOwnedCard(ctx, user, tarjetaId);
  const c = collections(ctx.db);

  const session = ctx.client.startSession();
  try {
    const result = await session.withTransaction(async (): Promise<PurchaseResult> => {
      const tarjeta = await lockActiveCard(ctx, card._id, user.userId, session);
      const prior = await c.tarjetaMovimiento.findOne(
        { tarjeta_id: tarjeta._id, idempotencyKey: key },
        { session },
      );
      if (prior) {
        if (prior.importeCents !== input.importeCents || prior.concepto !== input.concepto) {
          throw new DomainError(
            "IDEMPOTENCY_CONFLICT",
            "La clave de idempotencia ya se usó con otro contenido",
          );
        }
        const cuentaMovimiento = prior.movimiento_id
          ? ((await c.movimiento.findOne({ _id: prior.movimiento_id }, { session })) ?? undefined)
          : undefined;
        return { movimiento: prior, cuentaMovimiento, replayed: true };
      }

      const now = nowOf(ctx);
      const used =
        tarjeta.tipo === "credito"
          ? await drawnCredit(ctx.db, tarjeta._id, session)
          : await spentToday(ctx.db, tarjeta._id, now, session);
      if (!withinLimit(tarjeta.limiteCents, used, input.importeCents)) {
        throw new DomainError(
          "CARD_LIMIT_EXCEEDED",
          tarjeta.tipo === "credito"
            ? "supera el límite de crédito"
            : "supera el límite diario de la tarjeta",
        );
      }

      let posted: PostedOperation | undefined;
      if (tarjeta.tipo === "debito") {
        posted = await applyOperation(
          ctx,
          {
            idempotencyKey: `tarjeta:${tarjeta._id}:${key}`,
            tipo: "tarjeta",
            concepto: `Compra con tarjeta ${maskCard(tarjeta.last4)}: ${input.concepto}`,
            actor: user.userId,
            legs: [{ accountId: tarjeta.cuenta_id, amountCents: -input.importeCents }],
          },
          session,
        );
      }
      const movimiento: TarjetaMovimientoDoc = {
        _id: newId(),
        ...auditCreate(user.userId, now),
        tarjeta_id: tarjeta._id,
        idempotencyKey: key,
        importeCents: input.importeCents,
        concepto: input.concepto,
        fecha: now,
        ...(posted ? { movimiento_id: posted.movements[0]!._id } : {}),
      };
      await c.tarjetaMovimiento.insertOne(movimiento, { session });
      return { movimiento, cuentaMovimiento: posted?.movements[0], replayed: false };
    }, TX_OPTIONS);
    if (!result.replayed && result.cuentaMovimiento) {
      logOperation({
        operacionId: result.cuentaMovimiento.operacionId,
        tipo: "tarjeta",
        importeCents: result.movimiento.importeCents,
        patas: 1,
      });
    }
    return result;
  } finally {
    await session.endSession();
  }
}

export type SettlementResult = { operacionId: string; importeCents: number; replayed: boolean };

/**
 * FR-046, BR-12. Liquidación explícita del crédito: carga en la cuenta el importe dispuesto (exige saldo), asigna ese
 * movimiento a las compras liquidadas y deja el dispuesto en 0. Solo se liquidan las compras vistas dentro de la
 * transacción, así que una compra concurrente nunca se marca como liquidada sin haberse cobrado.
 */
export async function settleCredit(
  ctx: Ctx,
  user: SessionUser,
  tarjetaId: string,
  idempotencyKey: string,
): Promise<SettlementResult> {
  assertWritable(user);
  const key = scopedKey(user, idempotencyKey);
  const { tarjeta: card } = await loadOwnedCard(ctx, user, tarjetaId);
  if (card.tipo !== "credito") {
    throw new DomainError("VALIDATION_ERROR", "solo se liquidan tarjetas de crédito");
  }
  const c = collections(ctx.db);
  const ledgerKey = `liquidacion:${card._id}:${key}`;

  const session = ctx.client.startSession();
  try {
    const result = await session.withTransaction(async (): Promise<SettlementResult> => {
      const tarjeta = await lockActiveCard(ctx, card._id, user.userId, session);
      const prior = await c.movimiento.find({ idempotencyKey: ledgerKey }, { session }).toArray();
      if (prior.length > 0) {
        return {
          operacionId: prior[0]!.operacionId,
          importeCents: -prior[0]!.importeCents,
          replayed: true,
        };
      }
      const pending = await c.tarjetaMovimiento
        .find({ tarjeta_id: tarjeta._id, movimiento_id: { $exists: false } }, { session })
        .toArray();
      const total = pending.reduce((s, m) => s + m.importeCents, 0);
      if (total === 0)
        throw new DomainError("VALIDATION_ERROR", "no hay crédito dispuesto que liquidar");

      const posted = await applyOperation(
        ctx,
        {
          idempotencyKey: ledgerKey,
          tipo: "tarjeta",
          concepto: `Liquidación de crédito ${maskCard(tarjeta.last4)}`,
          actor: user.userId,
          legs: [{ accountId: tarjeta.cuenta_id, amountCents: -total }],
        },
        session,
      );
      await c.tarjetaMovimiento.updateMany(
        { _id: { $in: pending.map((m) => m._id) } },
        {
          $set: {
            movimiento_id: posted.movements[0]!._id,
            ...auditUpdate(user.userId, nowOf(ctx)),
          },
        },
        { session },
      );
      return { operacionId: posted.operacionId, importeCents: total, replayed: false };
    }, TX_OPTIONS);
    if (!result.replayed)
      logOperation({
        operacionId: result.operacionId,
        tipo: "tarjeta",
        importeCents: result.importeCents,
        patas: 1,
      });
    return result;
  } finally {
    await session.endSession();
  }
}

/** Cancelar una tarjeta (v0.7): un crédito con dispuesto pendiente no se cancela hasta liquidarlo. */
export async function cancelCard(
  ctx: Ctx,
  user: SessionUser,
  tarjetaId: string,
): Promise<TarjetaDoc> {
  assertWritable(user);
  const { tarjeta: card } = await loadOwnedCard(ctx, user, tarjetaId);
  const session = ctx.client.startSession();
  try {
    return await session.withTransaction(async () => {
      const tarjeta = await lockActiveCard(ctx, card._id, user.userId, session);
      if (tarjeta.tipo === "credito" && (await drawnCredit(ctx.db, tarjeta._id, session)) > 0) {
        throw new DomainError(
          "INVALID_TRANSITION",
          "liquida el crédito dispuesto antes de cancelar la tarjeta",
        );
      }
      const done = await collections(ctx.db).tarjeta.findOneAndUpdate(
        { _id: tarjeta._id },
        { $set: { estado: "cancelada", ...auditUpdate(user.userId, nowOf(ctx)) } },
        { session, returnDocument: "after" },
      );
      return done!;
    }, TX_OPTIONS);
  } finally {
    await session.endSession();
  }
}

/** FR-049: compras de la tarjeta (débito y crédito), de la más reciente a la más antigua, paginadas. */
export async function cardMovements(
  ctx: Ctx,
  user: SessionUser,
  tarjetaId: string,
  rawPage: unknown = {},
) {
  const { page, size } = parseOrThrow(pageSchema, rawPage);
  const { tarjeta } = await loadOwnedCard(ctx, user, tarjetaId);
  const col = collections(ctx.db).tarjetaMovimiento;
  const [items, total] = await Promise.all([
    col
      .find({ tarjeta_id: tarjeta._id })
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * size)
      .limit(size)
      .toArray(),
    col.countDocuments({ tarjeta_id: tarjeta._id }),
  ]);
  return {
    tarjeta,
    movimientos: items,
    page,
    size,
    total,
    pages: Math.max(1, Math.ceil(total / size)),
  };
}
