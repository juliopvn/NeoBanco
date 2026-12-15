import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { Role, SessionUser } from "@/domain/auth";
import { DomainError } from "@/domain/errors";
import { SESSION_COOKIE, sessionUserFromCookie } from "./auth";
import { ConfigError, getConfig } from "./config";
import { getDb } from "./mongo";

/** FR-009: todo route handler y server action llama a esto; sin sesión 401, con rol insuficiente 403. */
export async function requireUser(role?: Role): Promise<SessionUser> {
  const jar = await cookies();
  const user = await sessionUserFromCookie(
    { db: await getDb(), secret: getConfig().AUTH_SECRET },
    jar.get(SESSION_COOKIE)?.value,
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
  console.error(
    JSON.stringify({ level: "error", msg: "error no controlado", name: (e as Error)?.name }),
  );
  return NextResponse.json({ code: "INTERNAL", message: "error interno" }, { status: 500 });
}

/** Para páginas (server components): sin sesión o con otro rol, redirige a /login. */
export async function pageUser(role?: Role): Promise<SessionUser> {
  try {
    return await requireUser(role);
  } catch (e) {
    if (e instanceof DomainError) redirect("/login");
    throw e;
  }
}
