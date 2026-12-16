/**
 * Cabeceras de seguridad y CSP real (NFR-005). La CSP lleva un nonce distinto en cada petición: los scripts solo
 * se ejecutan con ese nonce ('strict-dynamic'), sin 'unsafe-inline' ni en scripts ni en estilos.
 * Ni la app ni Next usan eval en producción; solo el desarrollo lo necesita (HMR, pilas de error de React). Por la misma
 * razón, en desarrollo Next inyecta `<style>` sin nonce: ahí (y solo ahí) `style-src` admite 'unsafe-inline'; en producción
 * los estilos son hojas externas y la política es estricta.
 */
export type SecurityOptions = {
  nonce: string;
  /** NODE_ENV === "development": añade 'unsafe-eval' a script-src. */
  dev: boolean;
  /** APP_ENV === "local": no fuerza HTTPS (HSTS, upgrade-insecure-requests) en http://localhost. */
  local: boolean;
};

export function buildCsp({ nonce, dev, local }: SecurityOptions): string {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    dev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(local ? [] : ["upgrade-insecure-requests"]),
  ];
  return directives.join("; ");
}

export function securityHeaders(opts: SecurityOptions): Record<string, string> {
  return {
    "Content-Security-Policy": buildCsp(opts),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    // La app no usa ninguna de estas capacidades; el pago se hace en la página alojada de Stripe.
    "Permissions-Policy":
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    ...(opts.local ? {} : { "Strict-Transport-Security": "max-age=63072000; includeSubDomains" }),
  };
}

/** `x-request-id` viene del cliente: solo se acepta con forma de UUID; si no, se genera uno (evita ruido o falsificación en los logs). */
export const REQUEST_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const safeRequestId = (incoming: string | null): string =>
  incoming && REQUEST_ID_RE.test(incoming) ? incoming : crypto.randomUUID();
