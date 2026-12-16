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

/** Cada petición recibe un `x-request-id` (también en la respuesta) para correlacionar sus logs. */
function pass(req: NextRequest) {
  const requestId = req.headers.get("x-request-id") ?? crypto.randomUUID();
  const headers = new Headers(req.headers);
  headers.set("x-request-id", requestId);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("x-request-id", requestId);
  return res;
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.includes(pathname)) return pass(req);
  const ok = verifySession(
    req.cookies.get(SESSION_COOKIE)?.value,
    new Date(),
    getConfig().AUTH_SECRET,
  );
  if (ok) {
    // BR-07, FR-083: con una impersonación en la cookie solo se permite leer (y salir de ella).
    const writes = !["GET", "HEAD", "OPTIONS"].includes(req.method);
    if (ok.imp && writes && pathname !== "/api/admin/impersonar/salir") {
      return NextResponse.json(
        {
          code: "IMPERSONATION_READ_ONLY",
          message: "impersonación en solo lectura: no se pueden hacer operaciones",
        },
        { status: 403 },
      );
    }
    return pass(req);
  }
  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { code: "UNAUTHENTICATED", message: "sesión requerida" },
      { status: 401 },
    );
  }
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
