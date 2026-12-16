import { describe, expect, it } from "vitest";
import { sessionCookieOptions, signSession, verifySession } from "./session";

const SECRET = "s".repeat(32);
const t0 = new Date("2026-12-15T10:00:00Z");
const DAY = 24 * 60 * 60_000;

describe("cookie de sesión firmada", () => {
  it("round-trip: devuelve el usuario", () => {
    const c = signSession("u1", t0, SECRET);
    expect(verifySession(c, new Date(t0.getTime() + 1000), SECRET)?.userId).toBe("u1");
  });
  it("caduca a los 7 días exactos (AC-FR-005-2)", () => {
    const c = signSession("u1", t0, SECRET);
    expect(verifySession(c, new Date(t0.getTime() + 7 * DAY - 60_000), SECRET)).not.toBeNull();
    expect(verifySession(c, new Date(t0.getTime() + 7 * DAY), SECRET)).toBeNull();
  });
  it("rechaza firma alterada, otro secreto, payload manipulado y basura", () => {
    const c = signSession("u1", t0, SECRET);
    const [p, s] = c.split(".");
    const forged = Buffer.from(JSON.stringify({ sub: "admin", iat: t0.getTime() })).toString(
      "base64url",
    );
    expect(verifySession(`${p}.${s!.slice(0, -2)}xx`, t0, SECRET)).toBeNull();
    expect(verifySession(c, t0, "otro".repeat(10))).toBeNull();
    expect(verifySession(`${forged}.${s}`, t0, SECRET)).toBeNull();
    for (const bad of [undefined, "", "abc", "a.b.c", `${p}.`, `.${s}`]) {
      expect(verifySession(bad, t0, SECRET)).toBeNull();
    }
  });
  it("opciones: httpOnly, SameSite=Lax, 7 días; Secure solo fuera de local (FR-005)", () => {
    expect(sessionCookieOptions("local")).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      maxAge: 604800,
    });
    expect(sessionCookieOptions("production").secure).toBe(true);
  });
  it("la impersonación (imp) viaja firmada, conserva la caducidad original y no se puede añadir ni quitar sin la clave", () => {
    const base = signSession("admin1", t0, SECRET);
    expect(verifySession(base, t0, SECRET)).toEqual({ userId: "admin1", issuedAt: t0 });
    const imp = signSession("admin1", t0, SECRET, "audit1");
    expect(verifySession(imp, new Date(t0.getTime() + 1000), SECRET)).toMatchObject({
      userId: "admin1",
      imp: "audit1",
      issuedAt: t0,
    });
    // misma caducidad: a los 7 días caduca también con imp
    expect(verifySession(imp, new Date(t0.getTime() + 7 * DAY), SECRET)).toBeNull();
    // meter un imp en una cookie sin él, o cambiarlo, invalida la firma
    const [p, sig] = imp.split(".");
    const forged = Buffer.from(
      JSON.stringify({ sub: "admin1", iat: t0.getTime(), imp: "otro" }),
    ).toString("base64url");
    expect(verifySession(`${forged}.${sig}`, t0, SECRET)).toBeNull();
    expect(verifySession(`${p}.${base.split(".")[1]}`, t0, SECRET)).toBeNull();
    expect(base).not.toBe(imp);
  });
});
