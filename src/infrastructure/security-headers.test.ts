import { describe, expect, it } from "vitest";
import { buildCsp, REQUEST_ID_RE, safeRequestId, securityHeaders } from "./security-headers";

const base = { nonce: "abc123", dev: false, local: false };

describe("CSP y cabeceras de seguridad (NFR-005)", () => {
  it("la CSP exige el nonce en scripts y estilos, sin unsafe-inline ni unsafe-eval en producción", () => {
    const csp = buildCsp(base);
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).toContain("style-src 'self' 'nonce-abc123'");
    expect(csp).not.toContain("unsafe-inline");
    expect(csp).not.toContain("unsafe-eval");
  });

  it("bloquea objetos, marcos y bases ajenas, y limita formularios y conexiones al propio origen", () => {
    const csp = buildCsp(base);
    for (const d of [
      "default-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "connect-src 'self'",
    ]) {
      expect(csp).toContain(d);
    }
  });

  it("solo el desarrollo añade unsafe-eval (HMR) y unsafe-inline en estilos; en local no se fuerza HTTPS", () => {
    const dev = buildCsp({ ...base, dev: true });
    expect(dev).toContain("'unsafe-eval'");
    expect(dev).toContain("style-src 'self' 'unsafe-inline'");
    expect(dev).not.toMatch(/script-src[^;]*'unsafe-inline'/); // los scripts siguen exigiendo nonce
    expect(buildCsp(base)).not.toContain("unsafe-inline");
    expect(buildCsp({ ...base, local: true })).not.toContain("upgrade-insecure-requests");
    expect(buildCsp(base)).toContain("upgrade-insecure-requests");
  });

  it("cada nonce aparece en la política", () => {
    expect(buildCsp({ ...base, nonce: "n1" })).toContain("'nonce-n1'");
    expect(buildCsp({ ...base, nonce: "n2" })).toContain("'nonce-n2'");
  });

  it("incluye el resto de cabeceras; HSTS solo fuera de local", () => {
    const prod = securityHeaders(base);
    expect(prod["X-Content-Type-Options"]).toBe("nosniff");
    expect(prod["X-Frame-Options"]).toBe("DENY");
    expect(prod["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(prod["Permissions-Policy"]).toContain("camera=()");
    expect(prod["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(prod["Strict-Transport-Security"]).toContain("max-age=");
    expect(securityHeaders({ ...base, local: true })["Strict-Transport-Security"]).toBeUndefined();
  });
});

describe("x-request-id entrante", () => {
  it("solo se acepta un UUID; cualquier otra cosa se sustituye por uno generado", () => {
    const ok = "0b6f6f8e-3c7d-4a5e-9a51-2f0d2f4f9b11";
    expect(safeRequestId(ok)).toBe(ok);
    for (const bad of [
      null,
      "",
      "x",
      "<script>alert(1)</script>",
      "a".repeat(500),
      `${ok}\nX-Injected: 1`,
      "0b6f6f8e-3c7d-4a5e-9a51-2f0d2f4f9b1",
    ]) {
      const out = safeRequestId(bad);
      expect(out).not.toBe(bad);
      expect(out).toMatch(REQUEST_ID_RE);
    }
  });
});
