import { createHmac, timingSafeEqual } from "node:crypto";
import { SESSION_DAYS, sessionIsValid } from "@/domain/auth";

/** Cookie de sesión firmada con AUTH_SECRET (ADR-003): `payload.firma`, ambas en base64url. */
export const SESSION_COOKIE = "nb_session";

type Payload = { sub: string; iat: number };

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const sign = (data: string, secret: string) =>
  createHmac("sha256", secret).update(data).digest("base64url");

export function signSession(userId: string, now: Date, secret: string): string {
  const payload = b64(JSON.stringify({ sub: userId, iat: now.getTime() } satisfies Payload));
  return `${payload}.${sign(payload, secret)}`;
}

/** Devuelve el usuario de la cookie si la firma es correcta y no ha caducado; si no, null. */
export function verifySession(
  value: string | undefined,
  now: Date,
  secret: string,
): { userId: string; issuedAt: Date } | null {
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
    return sessionIsValid(issuedAt, now) ? { userId: p.sub, issuedAt } : null;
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
