import { describe, expect, it } from "vitest";
import {
  cardInputSchema,
  generateLast4,
  maskCard,
  purchaseInputSchema,
  utcDayStart,
  withinLimit,
} from "./tarjetas";

describe("límites de tarjeta (BR-03, BR-04)", () => {
  it.each([
    [20000, 19000, 1000, true],
    [20000, 19000, 1001, false],
    [5000, 4000, 1000, true],
    [5000, 4000, 1001, false],
    [5000, 0, 5000, true],
    [5000, 0, 5001, false],
  ])("límite %i, usado %i, compra %i → %s", (limite, usado, imp, ok) => {
    expect(withinLimit(limite, usado, imp)).toBe(ok);
  });
});

describe("día UTC (FR-044)", () => {
  it("empieza a las 00:00:00.000 UTC, sea cual sea la hora", () => {
    expect(utcDayStart(new Date("2026-12-15T23:59:59.999Z")).toISOString()).toBe(
      "2026-12-15T00:00:00.000Z",
    );
    expect(utcDayStart(new Date("2026-12-16T00:00:00.000Z")).toISOString()).toBe(
      "2026-12-16T00:00:00.000Z",
    );
  });
});

describe("entrada de tarjeta y compra (FR-040, FR-042, FR-043)", () => {
  const ok = { cuentaId: "c", tipo: "debito", limiteCents: 5000 };
  it("acepta un límite entero positivo y rechaza lo demás", () => {
    expect(cardInputSchema.safeParse(ok).success).toBe(true);
    for (const bad of [
      { ...ok, limiteCents: undefined },
      { ...ok, limiteCents: 0 },
      { ...ok, limiteCents: 1.5 },
      { ...ok, limiteCents: "5000" },
      { ...ok, tipo: "x" },
      { ...ok, cuentaId: "" },
    ]) {
      expect(cardInputSchema.safeParse(bad).success).toBe(false);
    }
  });
  it("la compra exige comercio e importe positivo; recorta espacios", () => {
    expect(
      purchaseInputSchema.parse({ concepto: "  Supermercado ", importeCents: 1500 }).concepto,
    ).toBe("Supermercado");
    for (const bad of [
      { concepto: "", importeCents: 1 },
      { concepto: "   ", importeCents: 1 },
      { concepto: "x", importeCents: 0 },
      { concepto: "x", importeCents: 1.2 },
      { concepto: "x".repeat(101), importeCents: 1 },
    ]) {
      expect(purchaseInputSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe("máscara (FR-041)", () => {
  it("genera 4 dígitos (con ceros a la izquierda) y la máscara no revela más", () => {
    for (let i = 0; i < 200; i++) expect(generateLast4()).toMatch(/^\d{4}$/);
    expect(maskCard("0042")).toBe("•••• 0042");
  });
});
