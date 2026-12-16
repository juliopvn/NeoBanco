import { NextResponse, type NextRequest } from "next/server";
import { DomainError } from "@/domain/errors";
import { verifyMagicLink } from "@/infrastructure/auth";
import { getConfig } from "@/infrastructure/config";
import { bindRequestContext, problem } from "@/infrastructure/http-auth";
import { getDb } from "@/infrastructure/mongo";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/infrastructure/session";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const c = getConfig();
  const token = req.nextUrl.searchParams.get("token");
  try {
    await bindRequestContext();
    if (!token) throw new DomainError("TOKEN_INVALID", "falta el token");
    const user = await verifyMagicLink({ db: await getDb() }, token);
    const res = NextResponse.redirect(new URL("/", c.APP_URL), 303);
    res.cookies.set(
      SESSION_COOKIE,
      signSession(user._id, new Date(), c.AUTH_SECRET),
      sessionCookieOptions(c.APP_ENV),
    );
    return res;
  } catch (e) {
    if (e instanceof DomainError && e.code === "TOKEN_INVALID") {
      return NextResponse.redirect(new URL("/login?error=token_invalid", c.APP_URL), 303);
    }
    return problem(e);
  }
}
