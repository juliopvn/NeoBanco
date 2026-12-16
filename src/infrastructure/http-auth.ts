import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { Role, SessionUser } from "@/domain/auth";
import { DomainError } from "@/domain/errors";
import { SESSION_COOKIE, sessionUserFromCookie } from "./auth";
import { verifySession } from "./session";
import { ConfigError, getConfig } from "./config";
import { getDb } from "./mongo";
import { bindRequest, log } from "./observability/logger";

/** FR-009: todo route handler y server action llama a esto; sin sesión 401, con rol insuficiente 403. */
export async function requireUser(role?: Role): Promise<SessionUser> {
  await bindRequestContext();
  const jar = await cookies();
  const cookie = jar.get(SESSION_COOKIE)?.value;
  // Sin cookie no hace falta tocar la base (las pantallas públicas no dependen de Mongo).
  if (!cookie) throw new DomainError("UNAUTHENTICATED", "sesión requerida");
  const user = await sessionUserFromCookie(
    { db: await getDb(), secret: getConfig().AUTH_SECRET },
    cookie,
  );
  if (!user) throw new DomainError("UNAUTHENTICATED", "sesión requerida");
  if (role && user.role !== role) throw new DomainError("FORBIDDEN", "permiso insuficiente");
  return user;
}

/** Traduce los errores de dominio al catálogo HTTP; lo inesperado es 500 sin detalles. */
export function problem(e: unknown): NextResponse {
  if (e instanceof DomainError) {
    return NextResponse.json({ code: e.code, message: e.message }, { status: e.http });
  }
  if (e instanceof ConfigError) {
    return NextResponse.json({ code: "SERVICE_UNAVAILABLE", message: e.message }, { status: 503 });
  }
  log("error", "error no controlado", { name: (e as Error)?.name });
  return NextResponse.json({ code: "INTERNAL", message: "error interno" }, { status: 500 });
}

/** Para páginas (server components): sin sesión, a /login; con otro rol, al inicio (que ofrece lo que le corresponde). */
export async function pageUser(role?: Role): Promise<SessionUser> {
  try {
    return await requireUser(role);
  } catch (e) {
    if (e instanceof DomainError) redirect(e.code === "FORBIDDEN" ? "/" : "/login");
    throw e;
  }
}

/** La cookie de sesión ya verificada (firma y caducidad), para conservar su `issuedAt` al cambiar de modo. */
export async function verifiedSessionCookie() {
  const jar = await cookies();
  return verifySession(jar.get(SESSION_COOKIE)?.value, new Date(), getConfig().AUTH_SECRET);
}

/** El usuario efectivo de la petición, o null sin sesión (para pantallas públicas que se adaptan al rol). */
export async function currentUserOrNull(): Promise<SessionUser | null> {
  try {
    return await requireUser();
  } catch (e) {
    if (e instanceof DomainError) return null;
    throw e;
  }
}

/** Toda petición lleva un identificador (lo pone el proxy) que acompaña a sus logs como `requestId` y, si no hay otro, `operacionId`. */
export async function bindRequestContext(): Promise<string> {
  const id = (await headers()).get("x-request-id") ?? undefined;
  return bindRequest(id);
}
