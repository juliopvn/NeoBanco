import { NextResponse } from "next/server";
import { getConfig } from "@/infrastructure/config";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { SESSION_COOKIE, sessionCookieOptions } from "@/infrastructure/session";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    await requireUser();
    const res = new NextResponse(null, { status: 204 });
    res.cookies.set(SESSION_COOKIE, "", {
      ...sessionCookieOptions(getConfig().APP_ENV),
      maxAge: 0,
    });
    return res;
  } catch (e) {
    return problem(e);
  }
}
