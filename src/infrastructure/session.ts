import { createHmac, timingSafeEqual } from "node:crypto";
import { SESSION_DAYS, sessionIsValid } from "@/domain/auth";

/** Cookie de sesión firmada con AUTH_SECRET (ADR-003): `payload.firma`, ambas en base64url. */
export const SESSION_COOKIE = "nb_session";

type Payload = { sub: string; iat: number; imp?: string };

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const sign = (data: string, secret: string) =>
  createHmac("sha256", secret).update(data).digest("base64url");

/**
 * `issuedAt` fija la caducidad de 7 días: al iniciar o terminar una impersonación se conserva la original,
 * así impersonar nunca alarga la sesión. `imp` es el id del registro de auditoría de la impersonación activa.
 */
export function signSession(userId: string, issuedAt: Date, secret: string, imp?: string): string {
  const payload = b64(
    JSON.stringify({
      sub: userId,
      iat: issuedAt.getTime(),
      ...(imp ? { imp } : {}),
    } satisfies Payload),
  );
  return `${payload}.${sign(payload, secret)}`;
}

/** Devuelve el usuario de la cookie si la firma es correcta y no ha caducado; si no, null. */
export function verifySession(
  value: string | undefined,
  now: Date,
  secret: string,
): { userId: string; issuedAt: Date; imp?: string } | null {
  if (!value) return null;
  const [payload, sig, extra] = value.split(".");
  if (!payload || !sig || extra !== undefined) return null;
  const expected = Buffer.from(sign(payload, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const p = JSON.parse(Buffer.from(payload, "base64url").toString()) as Partial<Payload>;
    if (typeof p.sub !== "string" || typeof p.iat !== "number") return null;
    const issuedAt = new Date(p.iat);
    if (p.imp !== undefined && typeof p.imp !== "string") return null;
    return sessionIsValid(issuedAt, now)
      ? { userId: p.sub, issuedAt, ...(p.imp ? { imp: p.imp } : {}) }
      : null;
  } catch {
    return null;
  }
}

/** FR-005: httpOnly, SameSite=Lax, 7 días; Secure fuera de local. */
export function sessionCookieOptions(appEnv: string) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: appEnv !== "local",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}
