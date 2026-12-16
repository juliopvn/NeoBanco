import { createHash, randomBytes } from "node:crypto";
import type { Db } from "mongodb";
import { auditCreate, auditUpdate } from "@/domain/audit";
import {
  MAGIC_LINK_RATE,
  magicLinkIsValid,
  normalizeEmail,
  ownsAccount,
  rateLimitExceeded,
  type SessionUser,
} from "@/domain/auth";
import type { UsuarioDoc } from "@/domain/entities";
import { DomainError } from "@/domain/errors";
import { newId } from "@/domain/ids";
import { collections } from "./collections";
import type { Mailer } from "./mailer";
import { SESSION_COOKIE, verifySession } from "./session";

export { SESSION_COOKIE };

type Ctx = { db: Db; now?: () => Date };
const nowOf = (ctx: Ctx) => (ctx.now ?? (() => new Date()))();

/** FR-002: en base solo se guarda el hash del token. */
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * FR-001, FR-002, FR-006. Devuelve `sent:false` si el email no existe: el llamante responde igual
 * que en el caso válido (AC-FR-001-2). Si el envío falla, el token no queda utilizable y el error sube (F-06).
 */
export async function requestMagicLink(
  ctx: Ctx & { mailer: Mailer; appUrl: string; ttlMinutes: number },
  rawEmail: string,
): Promise<{ sent: boolean }> {
  const now = nowOf(ctx);
  const cols = collections(ctx.db);
  const user = await cols.usuario.findOne({ email: normalizeEmail(rawEmail) });
  if (!user) return { sent: false };

  const since = new Date(now.getTime() - MAGIC_LINK_RATE.windowMinutes * 60_000);
  const recent = await cols.magicLinkToken.countDocuments({
    usuario_id: user._id,
    createdAt: { $gt: since },
  });
  if (rateLimitExceeded(recent)) {
    throw new DomainError("RATE_LIMITED", "demasiadas solicitudes; inténtalo más tarde");
  }

  const token = randomBytes(32).toString("base64url");
  const doc = {
    _id: newId(),
    ...auditCreate("system", now),
    usuario_id: user._id,
    tokenHash: hashToken(token),
    expiraEn: new Date(now.getTime() + ctx.ttlMinutes * 60_000),
  };
  await cols.magicLinkToken.insertOne(doc);
  try {
    await ctx.mailer.send({
      to: user.email,
      subject: "Tu enlace de acceso a NeoBanco",
      text: `Entra en NeoBanco con este enlace (caduca en ${ctx.ttlMinutes} minutos y solo vale una vez):\n\n${ctx.appUrl}/api/auth/verify?token=${token}\n`,
    });
  } catch (e) {
    await cols.magicLinkToken.deleteOne({ _id: doc._id });
    throw e;
  }
  return { sent: true };
}

/** FR-003, FR-004: canje atómico; un token usado, caducado o desconocido es TOKEN_INVALID. */
export async function verifyMagicLink(ctx: Ctx, token: string): Promise<UsuarioDoc> {
  const now = nowOf(ctx);
  const cols = collections(ctx.db);
  const tokenHash = hashToken(token);
  const found = await cols.magicLinkToken.findOne({ tokenHash });
  const invalid = () => new DomainError("TOKEN_INVALID", "enlace no válido, caducado o ya usado");
  if (!found) throw invalid();
  const ttl = Math.round((found.expiraEn.getTime() - found.createdAt.getTime()) / 60_000);
  if (!magicLinkIsValid(found, ttl, now)) throw invalid();

  const claimed = await cols.magicLinkToken.findOneAndUpdate(
    { _id: found._id, usadoEn: { $exists: false }, expiraEn: { $gt: now } },
    { $set: { usadoEn: now, ...auditUpdate(found.usuario_id, now) } },
  );
  if (!claimed) throw invalid();
  const user = await cols.usuario.findOne({ _id: claimed.usuario_id });
  if (!user) throw invalid();
  return user;
}

/**
 * Resuelve la sesión de una cookie a un usuario existente (el rol se lee de la base, no de la cookie).
 * Con una impersonación activa devuelve al usuario impersonado, marcado con `impersonatedBy`. La impersonación
 * solo vale mientras su registro de auditoría siga abierto: salir (aunque sea desde otra pestaña) la revoca en servidor.
 */
export async function sessionUserFromCookie(
  ctx: Ctx & { secret: string },
  cookieValue: string | undefined,
): Promise<SessionUser | null> {
  const s = verifySession(cookieValue, nowOf(ctx), ctx.secret);
  if (!s) return null;
  const cols = collections(ctx.db);
  const user = await cols.usuario.findOne({ _id: s.userId });
  if (!user) return null;
  if (s.imp && user.role === "admin") {
    const audit = await cols.auditoriaImpersonacion.findOne({
      _id: s.imp,
      admin_id: user._id,
      fin: { $exists: false },
    });
    const target = audit ? await cols.usuario.findOne({ _id: audit.usuario_id }) : null;
    if (audit && target) {
      return {
        userId: target._id,
        role: target.role,
        impersonatedBy: user._id,
        impersonationId: audit._id,
      };
    }
  }
  return { userId: user._id, role: user.role };
}

/** FR-008: devuelve la cuenta solo si es del usuario; si no existe o es ajena, NOT_FOUND (no revela cuál). */
export async function loadOwnedAccount(ctx: Ctx, user: SessionUser, cuentaId: string) {
  const cuenta = await collections(ctx.db).cuenta.findOne({ _id: cuentaId });
  if (!cuenta || !ownsAccount(user, cuenta.usuario_id)) {
    throw new DomainError("NOT_FOUND", "cuenta no encontrada");
  }
  return cuenta;
}
