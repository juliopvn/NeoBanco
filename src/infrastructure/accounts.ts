import { MongoServerError, type Db } from "mongodb";
import { auditCreate, auditUpdate } from "@/domain/audit";
import { assertWritable, type SessionUser } from "@/domain/auth";
import { closeBlockers, pageSchema, parseOrThrow } from "@/domain/cuentas";
import { cuentaSchema, usuarioSchema, type CuentaDoc, type UsuarioDoc } from "@/domain/entities";
import { DomainError } from "@/domain/errors";
import { generateIbanEs } from "@/domain/iban";
import { newId } from "@/domain/ids";
import { collections } from "./collections";
import { loadOwnedAccount } from "./auth";
import { assertReferences } from "./integrity";

type Ctx = { db: Db; now?: () => Date };
const nowOf = (ctx: Ctx) => (ctx.now ?? (() => new Date()))();

export async function createUser(
  ctx: Ctx,
  data: { dni?: string; nombre: string; email: string; role: "admin" | "usuario" },
  actor = "system",
): Promise<UsuarioDoc> {
  const doc = usuarioSchema.parse({
    _id: newId(),
    ...auditCreate(actor, nowOf(ctx)),
    ...data,
    email: data.email.trim().toLowerCase(),
  });
  try {
    await collections(ctx.db).usuario.insertOne(doc);
  } catch (e) {
    if (e instanceof MongoServerError && e.code === 11000) {
      throw new DomainError("VALIDATION_ERROR", "email o DNI ya registrados");
    }
    throw e;
  }
  return doc;
}

/** Abre una cuenta con saldo 0 e IBAN ES válido y único (FR-010). Las reglas de listado y cierre llegan en A.4. */
export async function openAccount(
  ctx: Ctx,
  usuarioId: string,
  actor = usuarioId,
): Promise<CuentaDoc> {
  await assertReferences(ctx.db, [{ collection: "usuario", id: usuarioId, label: "usuario" }]);
  for (let attempt = 0; attempt < 5; attempt++) {
    const doc = cuentaSchema.parse({
      _id: newId(),
      ...auditCreate(actor, nowOf(ctx)),
      usuario_id: usuarioId,
      iban: generateIbanEs(),
      saldoCents: 0,
      fecha: nowOf(ctx),
      estado: "abierta",
      version: 0,
    });
    try {
      await collections(ctx.db).cuenta.insertOne(doc);
      return doc;
    } catch (e) {
      if (!(e instanceof MongoServerError && e.code === 11000)) throw e; // IBAN repetido: se genera otro
    }
  }
  throw new Error("no se pudo generar un IBAN único");
}

// ---- A.4: listado, detalle, cierre (FR-011, FR-012, FR-013) ----

/** FR-011: solo las cuentas del usuario, abiertas y cerradas. */
export async function listAccounts(ctx: Ctx, user: SessionUser): Promise<CuentaDoc[]> {
  return collections(ctx.db)
    .cuenta.find({ usuario_id: user.userId })
    .sort({ createdAt: 1, _id: 1 })
    .toArray();
}

/** FR-012: detalle de una cuenta propia con movimientos paginados, del más reciente al más antiguo. */
export async function getAccountDetail(
  ctx: Ctx,
  user: SessionUser,
  cuentaId: string,
  rawPage: unknown = {},
) {
  const { page, size } = parseOrThrow(pageSchema, rawPage);
  const cuenta = await loadOwnedAccount(ctx, user, cuentaId);
  const mov = collections(ctx.db).movimiento;
  const [items, total] = await Promise.all([
    mov
      .find({ cuenta_id: cuenta._id })
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * size)
      .limit(size)
      .toArray(),
    mov.countDocuments({ cuenta_id: cuenta._id }),
  ]);
  return {
    cuenta,
    movimientos: items,
    page,
    size,
    total,
    pages: Math.max(1, Math.ceil(total / size)),
  };
}

/** FR-013, BR-02: cierre con reglas. El saldo 0 se exige en la propia actualización, no solo antes (FR-027). */
export async function closeAccount(
  ctx: Ctx,
  user: SessionUser,
  cuentaId: string,
): Promise<CuentaDoc> {
  assertWritable(user);
  const cuenta = await loadOwnedAccount(ctx, user, cuentaId);
  if (cuenta.estado === "cerrada")
    throw new DomainError("ACCOUNT_CLOSED", "la cuenta ya está cerrada");
  const c = collections(ctx.db);
  const [activeCards, activeMandates] = await Promise.all([
    c.tarjeta.countDocuments({ cuenta_id: cuenta._id, estado: "activa" }),
    c.domiciliacion.countDocuments({ cuenta_id: cuenta._id, estado: "activa" }),
  ]);
  const blockers = closeBlockers({ saldoCents: cuenta.saldoCents, activeCards, activeMandates });
  if (blockers.length > 0) {
    throw new DomainError("ACCOUNT_NOT_CLOSABLE", `no se puede cerrar: ${blockers.join(", ")}`);
  }
  const now = nowOf(ctx);
  const closed = await c.cuenta.findOneAndUpdate(
    { _id: cuenta._id, estado: "abierta", saldoCents: 0 },
    { $set: { estado: "cerrada", ...auditUpdate(user.userId, now) }, $inc: { version: 1 } },
    { returnDocument: "after" },
  );
  if (!closed) {
    throw new DomainError("ACCOUNT_NOT_CLOSABLE", "no se puede cerrar: el saldo cambió");
  }
  return closed;
}
