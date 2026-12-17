import { NextResponse } from "next/server";
import { getConfig } from "@/infrastructure/config";
import { problem, requireUser, verifiedSessionCookie } from "@/infrastructure/http-auth";
import { startImpersonation } from "@/infrastructure/impersonation";
import { getDb } from "@/infrastructure/mongo";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/infrastructure/session";

export const dynamic = "force-dynamic";

/** FR-081, FR-086: solo un admin. Conserva la caducidad original de la sesión (impersonar no la alarga). */
export async function POST(_req: Request, { params }: { params: Promise<{ usuarioId: string }> }) {
  try {
    const admin = await requireUser("admin");
    const { usuarioId } = await params;
    const audit = await startImpersonation({ db: await getDb() }, admin, usuarioId);
    const c = getConfig();
    const session = (await verifiedSessionCookie())!;
    const res = NextResponse.json(
      { impersonando: audit.usuario_id, inicio: audit.inicio.toISOString() },
      { status: 201 },
    );
    res.cookies.set(
      SESSION_COOKIE,
      signSession(admin.userId, session.issuedAt, c.AUTH_SECRET, audit._id),
      sessionCookieOptions(c.APP_ENV),
    );
    return res;
  } catch (e) {
    return problem(e);
  }
}
