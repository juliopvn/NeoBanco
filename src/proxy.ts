import { NextResponse, type NextRequest } from "next/server";
import { getConfig } from "@/infrastructure/config";
import { SESSION_COOKIE, verifySession } from "@/infrastructure/session";

/**
 * Comprobación optimista de la cookie (FR-009). No sustituye la autorización real:
 * cada route handler y server action vuelve a comprobar sesión y rol con `requireUser`.
 */
const PUBLIC = [
  "/",
  "/login",
  "/api/auth/magic-link",
  "/api/auth/verify",
  "/api/health",
  "/api/stripe/webhook",
];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.includes(pathname)) return NextResponse.next();
  const ok = verifySession(
    req.cookies.get(SESSION_COOKIE)?.value,
    new Date(),
    getConfig().AUTH_SECRET,
  );
  if (ok) return NextResponse.next();
  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { code: "UNAUTHENTICATED", message: "sesión requerida" },
      { status: 401 },
    );
  }
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
