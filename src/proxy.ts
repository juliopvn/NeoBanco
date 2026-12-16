import { NextResponse, type NextRequest } from "next/server";
import { getConfig } from "@/infrastructure/config";
import { safeRequestId, securityHeaders } from "@/infrastructure/security-headers";
import { SESSION_COOKIE, verifySession } from "@/infrastructure/session";

/**
 * Comprobación optimista de la cookie (FR-009). No sustituye la autorización real:
 * cada route handler y server action vuelve a comprobar sesión y rol con `requireUser`.
 * Además pone en toda respuesta las cabeceras de seguridad y la CSP con nonce (NFR-005).
 */
const PUBLIC = [
  "/",
  "/login",
  "/api/auth/magic-link",
  "/api/auth/verify",
  "/api/health",
  "/api/stripe/webhook",
];

function secure<T extends NextResponse>(res: T, nonce: string): T {
  const config = getConfig();
  const headers = securityHeaders({
    nonce,
    dev: process.env.NODE_ENV === "development",
    local: config.APP_ENV === "local",
  });
  for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
  return res;
}

/** Cada petición recibe un `x-request-id` (también en la respuesta) y un nonce de CSP propios. */
function pass(req: NextRequest, nonce: string) {
  const requestId = safeRequestId(req.headers.get("x-request-id"));
  const headers = new Headers(req.headers);
  headers.set("x-request-id", requestId);
  headers.set("x-nonce", nonce);
  // Next lee la CSP de la petición para poner el nonce en sus propios scripts y estilos.
  headers.set(
    "Content-Security-Policy",
    securityHeaders({
      nonce,
      dev: process.env.NODE_ENV === "development",
      local: getConfig().APP_ENV === "local",
    })["Content-Security-Policy"]!,
  );
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("x-request-id", requestId);
  return secure(res, nonce);
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  if (PUBLIC.includes(pathname)) return pass(req, nonce);
  const ok = verifySession(
    req.cookies.get(SESSION_COOKIE)?.value,
    new Date(),
    getConfig().AUTH_SECRET,
  );
  if (ok) {
    // BR-07, FR-083: con una impersonación en la cookie solo se permite leer (y salir de ella).
    const writes = !["GET", "HEAD", "OPTIONS"].includes(req.method);
    if (ok.imp && writes && pathname !== "/api/admin/impersonar/salir") {
      return secure(
        NextResponse.json(
          {
            code: "IMPERSONATION_READ_ONLY",
            message: "impersonación en solo lectura: no se pueden hacer operaciones",
          },
          { status: 403 },
        ),
        nonce,
      );
    }
    return pass(req, nonce);
  }
  if (pathname.startsWith("/api/")) {
    return secure(
      NextResponse.json({ code: "UNAUTHENTICATED", message: "sesión requerida" }, { status: 401 }),
      nonce,
    );
  }
  return secure(NextResponse.redirect(new URL("/login", req.url)), nonce);
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
