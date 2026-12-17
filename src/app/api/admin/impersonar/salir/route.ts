import { NextResponse } from "next/server";
import { getConfig } from "@/infrastructure/config";
import { problem, requireUser, verifiedSessionCookie } from "@/infrastructure/http-auth";
import { endImpersonation } from "@/infrastructure/impersonation";
import { getDb } from "@/infrastructure/mongo";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/infrastructure/session";

export const dynamic = "force-dynamic";

/** FR-085, FR-084: salida explícita. Registra `fin` y devuelve la sesión normal del admin (misma caducidad). */
export async function POST() {
  try {
    const user = await requireUser(); // durante la impersonación el usuario efectivo es el impersonado
    const audit = await endImpersonation({ db: await getDb() }, user);
    const c = getConfig();
    const session = (await verifiedSessionCookie())!;
    const res = NextResponse.json({ fin: audit.fin?.toISOString() });
    res.cookies.set(
      SESSION_COOKIE,
      signSession(audit.admin_id, session.issuedAt, c.AUTH_SECRET),
      sessionCookieOptions(c.APP_ENV),
    );
    return res;
  } catch (e) {
    return problem(e);
  }
}
