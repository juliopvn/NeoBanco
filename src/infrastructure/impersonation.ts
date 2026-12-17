import type { Db } from "mongodb";
import { auditCreate, auditUpdate } from "@/domain/audit";
import type { SessionUser } from "@/domain/auth";
import type { AuditoriaImpersonacionDoc } from "@/domain/entities";
import { DomainError } from "@/domain/errors";
import { newId } from "@/domain/ids";
import { collections } from "./collections";

type Ctx = { db: Db; now?: () => Date };
const nowOf = (ctx: Ctx) => (ctx.now ?? (() => new Date()))();

/**
 * FR-081, FR-084, FR-086. Solo un admin que no esté ya impersonando puede empezar, y solo sobre un `usuario`.
 * Se registra `inicio` en `auditoriaImpersonacion`. Un registro que quedó abierto de una sesión anterior se cierra
 * ahora, para que haya como mucho una impersonación activa por admin.
 */
export async function startImpersonation(
  ctx: Ctx,
  admin: SessionUser,
  targetId: string,
): Promise<AuditoriaImpersonacionDoc> {
  if (admin.role !== "admin" || admin.impersonatedBy) {
    throw new DomainError("FORBIDDEN", "solo un admin puede impersonar");
  }
  const c = collections(ctx.db);
  const target = await c.usuario.findOne({ _id: targetId });
  if (!target) throw new DomainError("NOT_FOUND", "usuario no encontrado");
  if (target.role !== "usuario")
    throw new DomainError(
      "VALIDATION_ERROR",
      "solo se puede impersonar a usuarios, no a otro admin",
    );
  const now = nowOf(ctx);
  await c.auditoriaImpersonacion.updateMany(
    { admin_id: admin.userId, fin: { $exists: false } },
    { $set: { fin: now, ...auditUpdate(admin.userId, now) } },
  );
  const doc: AuditoriaImpersonacionDoc = {
    _id: newId(),
    ...auditCreate(admin.userId, now),
    admin_id: admin.userId,
    usuario_id: target._id,
    inicio: now,
    acciones: [],
  };
  await c.auditoriaImpersonacion.insertOne(doc);
  return doc;
}

/** FR-085, FR-084: salida explícita; registra `fin`. Sin impersonación activa es una transición inválida. */
export async function endImpersonation(
  ctx: Ctx,
  user: SessionUser,
): Promise<AuditoriaImpersonacionDoc> {
  if (!user.impersonatedBy || !user.impersonationId) {
    throw new DomainError("INVALID_TRANSITION", "no hay ninguna impersonación activa");
  }
  const now = nowOf(ctx);
  const done = await collections(ctx.db).auditoriaImpersonacion.findOneAndUpdate(
    { _id: user.impersonationId, admin_id: user.impersonatedBy, fin: { $exists: false } },
    { $set: { fin: now, ...auditUpdate(user.impersonatedBy, now) } },
    { returnDocument: "after" },
  );
  if (!done) throw new DomainError("INVALID_TRANSITION", "la impersonación ya había terminado");
  return done;
}
