import type { Db, MongoClient } from "mongodb";
import { auditCreate, auditUpdate } from "@/domain/audit";
import { assertWritable, type SessionUser } from "@/domain/auth";
import { parseOrThrow } from "@/domain/cuentas";
import type { SolicitudPrestamoDoc } from "@/domain/entities";
import { DomainError } from "@/domain/errors";
import { newId } from "@/domain/ids";
import {
  DOC_MAX_COUNT,
  invalidTransition,
  loanExpiryCutoff,
  loanInputSchema,
  loanSummary,
  rejectInputSchema,
  safeFileName,
  validateDocument,
} from "@/domain/prestamos";
import { loadOwnedAccount } from "./auth";
import { collections } from "./collections";
import { logOperation } from "./observability/logger";
import { applyOperation, recoverDuplicate, TX_OPTIONS } from "./ledger";
import type { ObjectStorage } from "./storage";

type Ctx = { client: MongoClient; db: Db; now?: () => Date };
const nowOf = (ctx: Ctx) => (ctx.now ?? (() => new Date()))();

/** FR-070: solicitud del usuario sobre una cuenta propia y abierta. Nace `solicitado`. */
export async function requestLoan(
  ctx: Ctx,
  user: SessionUser,
  raw: unknown,
): Promise<SolicitudPrestamoDoc> {
  assertWritable(user);
  const input = parseOrThrow(loanInputSchema, raw);
  const cuenta = await loadOwnedAccount(ctx, user, input.cuentaId);
  if (cuenta.estado !== "abierta")
    throw new DomainError("ACCOUNT_CLOSED", "la cuenta está cerrada");
  const now = nowOf(ctx);
  const doc: SolicitudPrestamoDoc = {
    _id: newId(),
    ...auditCreate(user.userId, now),
    usuario_id: user.userId,
    cuenta_id: cuenta._id,
    fecha: now,
    cantidadCents: input.cantidadCents,
    meses: input.meses,
    tipo: input.tipo,
    estado: "solicitado",
  };
  await collections(ctx.db).solicitudPrestamo.insertOne(doc);
  return doc;
}

/**
 * FR-077, BR-10: un préstamo aprobado con 7 días o más sin aceptar pasa a `expirado`. Se evalúa al consultar o
 * aceptar (sin job programado) y se persiste. La condición va en el filtro, así no pisa una aceptación concurrente.
 */
export async function expireDueLoans(
  ctx: Ctx,
  filter: { usuario_id?: string; _id?: string } = {},
): Promise<void> {
  const now = nowOf(ctx);
  await collections(ctx.db).solicitudPrestamo.updateMany(
    { ...filter, estado: "aprobado", fechaAprobacion: { $lte: loanExpiryCutoff(now) } },
    { $set: { estado: "expirado", fechaExpiracion: now, ...auditUpdate("system", now) } },
  );
}

async function loadOwnedLoan(
  ctx: Ctx,
  user: SessionUser,
  id: string,
): Promise<SolicitudPrestamoDoc> {
  const loan = await collections(ctx.db).solicitudPrestamo.findOne({ _id: id });
  if (!loan || loan.usuario_id !== user.userId)
    throw new DomainError("NOT_FOUND", "préstamo no encontrado");
  return loan;
}

/** FR-070: solicitudes propias, con la expiración al día. */
export async function listLoans(ctx: Ctx, user: SessionUser) {
  await expireDueLoans(ctx, { usuario_id: user.userId });
  const loans = await collections(ctx.db)
    .solicitudPrestamo.find({ usuario_id: user.userId })
    .sort({ createdAt: -1, _id: -1 })
    .toArray();
  return loans.map((loan) => ({ loan, ...loanSummary(loan.cantidadCents, loan.meses, loan.tipo) }));
}

/** FR-078: detalle con TIN y cuadro de amortización informativo (no genera movimientos). */
export async function getLoan(ctx: Ctx, user: SessionUser, id: string) {
  await loadOwnedLoan(ctx, user, id);
  await expireDueLoans(ctx, { _id: id });
  const loan = await loadOwnedLoan(ctx, user, id);
  return { loan, ...loanSummary(loan.cantidadCents, loan.meses, loan.tipo) };
}

function assertAdmin(user: SessionUser) {
  assertWritable(user);
  if (user.role !== "admin") throw new DomainError("FORBIDDEN", "solo el admin valida préstamos");
}

async function decide(
  ctx: Ctx,
  admin: SessionUser,
  id: string,
  to: "aprobado" | "rechazado",
  fields: Record<string, unknown>,
): Promise<SolicitudPrestamoDoc> {
  assertAdmin(admin);
  const c = collections(ctx.db);
  const loan = await c.solicitudPrestamo.findOne({ _id: id });
  if (!loan) throw new DomainError("NOT_FOUND", "préstamo no encontrado");
  // BR-06 / FR-076: el aprobador no es el solicitante.
  if (loan.usuario_id === admin.userId)
    throw new DomainError("FORBIDDEN", "no puedes validar tu propia solicitud");
  const now = nowOf(ctx);
  const done = await c.solicitudPrestamo.findOneAndUpdate(
    { _id: id, estado: "solicitado" },
    {
      $set: { estado: to, validadoPor: admin.userId, ...fields, ...auditUpdate(admin.userId, now) },
    },
    { returnDocument: "after" },
  );
  if (!done) throw invalidTransition(loan.estado, to);
  return done;
}

/** FR-071, FR-074, FR-076. */
export async function approveLoan(ctx: Ctx, admin: SessionUser, id: string) {
  return decide(ctx, admin, id, "aprobado", { fechaAprobacion: nowOf(ctx) });
}

/** FR-071: el rechazo exige motivo. */
export async function rejectLoan(ctx: Ctx, admin: SessionUser, id: string, raw: unknown) {
  assertAdmin(admin);
  const { motivo } = parseOrThrow(rejectInputSchema, raw);
  return decide(ctx, admin, id, "rechazado", { motivoRechazo: motivo, fechaRechazo: nowOf(ctx) });
}

export type AcceptResult = { loan: SolicitudPrestamoDoc; operacionId: string; replayed: boolean };

/**
 * FR-072–FR-075. Aceptar abona la cantidad en la cuenta destino: el cambio de estado y el abono van en una
 * transacción. El estado `aprobado→aceptado` es condicional, así que dos aceptaciones simultáneas abonan una sola vez;
 * repetir con la misma `Idempotency-Key` devuelve el resultado original. Si ya expiró (≥ 7 días) se persiste `expirado` y se rechaza.
 */
export async function acceptLoan(
  ctx: Ctx,
  user: SessionUser,
  id: string,
  idempotencyKey: string,
): Promise<AcceptResult> {
  assertWritable(user);
  if (!idempotencyKey?.trim())
    throw new DomainError("VALIDATION_ERROR", "falta la cabecera Idempotency-Key");
  const first = await loadOwnedLoan(ctx, user, id);
  const c = collections(ctx.db);
  const op = {
    idempotencyKey: `prestamo:${first._id}:${user.userId}:${idempotencyKey.trim()}`,
    tipo: "prestamo" as const,
    concepto: `Abono de préstamo ${first.tipo}`,
    actor: user.userId,
    legs: [{ accountId: first.cuenta_id, amountCents: first.cantidadCents }],
  };

  const replay = await c.movimiento.find({ idempotencyKey: op.idempotencyKey }).toArray();
  if (replay.length > 0)
    return { loan: first, operacionId: replay[0]!.operacionId, replayed: true };

  await expireDueLoans(ctx, { _id: first._id });
  const now = nowOf(ctx);
  const session = ctx.client.startSession();
  try {
    const result = await session.withTransaction(async (): Promise<AcceptResult> => {
      const accepted = await c.solicitudPrestamo.findOneAndUpdate(
        {
          _id: first._id,
          usuario_id: user.userId,
          estado: "aprobado",
          fechaAprobacion: { $gt: loanExpiryCutoff(now) },
        },
        { $set: { estado: "aceptado", fechaAceptacion: now, ...auditUpdate(user.userId, now) } },
        { session, returnDocument: "after" },
      );
      if (!accepted) {
        // Otra petición con la misma clave ya lo aceptó (reintento simultáneo): se devuelve su resultado.
        const done = await c.movimiento
          .find({ idempotencyKey: op.idempotencyKey }, { session })
          .toArray();
        if (done.length > 0) {
          const current = await c.solicitudPrestamo.findOne({ _id: first._id }, { session });
          return { loan: current ?? first, operacionId: done[0]!.operacionId, replayed: true };
        }
        const current = await c.solicitudPrestamo.findOne({ _id: first._id }, { session });
        throw invalidTransition(current?.estado ?? first.estado, "aceptado");
      }
      const posted = await applyOperation(ctx, op, session);
      return { loan: accepted, operacionId: posted.operacionId, replayed: false };
    }, TX_OPTIONS);
    if (!result.replayed)
      logOperation({
        operacionId: result.operacionId,
        tipo: "prestamo",
        importeCents: result.loan.cantidadCents,
        patas: 1,
      });
    return result;
  } catch (e) {
    const recovered = await recoverDuplicate(ctx, e, op);
    if (recovered) return { loan: first, operacionId: recovered.operacionId, replayed: true };
    throw e;
  } finally {
    await session.endSession();
  }
}

/** FR-079 [SUPUESTO v0.9]: adjunta un documento a una solicitud propia en estado `solicitado` (hasta 5). */
export async function addLoanDocument(
  ctx: Ctx,
  storage: ObjectStorage,
  user: SessionUser,
  id: string,
  file: { name: string; contentType: string; bytes: Uint8Array },
) {
  assertWritable(user);
  const loan = await loadOwnedLoan(ctx, user, id);
  validateDocument(file);
  if (loan.estado !== "solicitado")
    throw new DomainError("INVALID_TRANSITION", "ya no se pueden añadir documentos");
  const docId = newId();
  const doc = {
    id: docId,
    key: `prestamos/${loan._id}/${docId}`, // clave propia: nunca el nombre del usuario
    nombre: safeFileName(file.name),
    contentType: file.contentType,
    sizeBytes: file.bytes.byteLength,
  };
  await storage.put(doc.key, file.bytes, doc.contentType);
  const done = await collections(ctx.db).solicitudPrestamo.findOneAndUpdate(
    {
      _id: loan._id,
      estado: "solicitado",
      [`documentos.${DOC_MAX_COUNT - 1}`]: { $exists: false },
    },
    { $push: { documentos: doc }, $set: auditUpdate(user.userId, nowOf(ctx)) },
    { returnDocument: "after" },
  );
  if (!done) {
    await storage.remove(doc.key).catch(() => undefined); // sin referencia no queda objeto huérfano
    throw new DomainError(
      "VALIDATION_ERROR",
      `no se puede adjuntar: máximo ${DOC_MAX_COUNT} documentos y solo en solicitudes en estado solicitado`,
    );
  }
  return doc;
}

/** FR-079: descarga para el solicitante o el admin (que valida la solicitud). Cualquier otro: NOT_FOUND. */
export async function getLoanDocument(
  ctx: Ctx,
  storage: ObjectStorage,
  actor: SessionUser,
  loanId: string,
  docId: string,
) {
  const loan = await collections(ctx.db).solicitudPrestamo.findOne({ _id: loanId });
  const allowed = loan && (loan.usuario_id === actor.userId || actor.role === "admin");
  const doc = loan?.documentos?.find((d) => d.id === docId);
  if (!loan || !allowed || !doc) throw new DomainError("NOT_FOUND", "documento no encontrado");
  return { bytes: await storage.get(doc.key), doc };
}
