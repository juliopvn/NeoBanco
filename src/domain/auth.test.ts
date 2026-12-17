import { describe, expect, it } from "vitest";
import {
  magicLinkIsValid,
  normalizeEmail,
  ownsAccount,
  rateLimitExceeded,
  sessionIsValid,
} from "./auth";

const t0 = new Date("2026-12-15T10:00:00Z");
const at = (base: Date, ms: number) => new Date(base.getTime() + ms);
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

describe("magic link: caducidad y un solo uso (FR-003, FR-004)", () => {
  it.each([
    [14, true],
    [15, false],
    [16, false],
  ])("emitido hace %i min → válido=%s", (min, ok) => {
    expect(magicLinkIsValid({ createdAt: t0 }, 15, at(t0, min * MIN))).toBe(ok);
  });
  it("14 min 59 s sí, 15 min 0 s no", () => {
    expect(magicLinkIsValid({ createdAt: t0 }, 15, at(t0, 15 * MIN - 1000))).toBe(true);
    expect(magicLinkIsValid({ createdAt: t0 }, 15, at(t0, 15 * MIN))).toBe(false);
  });
  it("un token usado no vale aunque no haya caducado", () => {
    expect(magicLinkIsValid({ createdAt: t0, usadoEn: at(t0, 1000) }, 15, at(t0, 2000))).toBe(
      false,
    );
  });
  it("un token del futuro no vale", () => {
    expect(magicLinkIsValid({ createdAt: at(t0, MIN) }, 15, t0)).toBe(false);
  });
});

describe("sesión de 7 días (FR-005)", () => {
  it("6 d 23 h 59 min válida; 7 d rechazada", () => {
    expect(sessionIsValid(t0, at(t0, 7 * DAY - MIN))).toBe(true);
    expect(sessionIsValid(t0, at(t0, 7 * DAY))).toBe(false);
  });
});

describe("rate limit y propiedad", () => {
  it("5 previas se aceptan hasta la quinta; la sexta se limita (FR-006)", () => {
    expect(rateLimitExceeded(4)).toBe(false);
    expect(rateLimitExceeded(5)).toBe(true);
  });
  it("solo el dueño opera la cuenta (FR-008)", () => {
    expect(ownsAccount({ userId: "ana", role: "usuario" }, "ana")).toBe(true);
    expect(ownsAccount({ userId: "bruno", role: "usuario" }, "ana")).toBe(false);
  });
  it("normaliza el email", () =>
    expect(normalizeEmail("  Ana@Example.COM ")).toBe("ana@example.com"));
});
