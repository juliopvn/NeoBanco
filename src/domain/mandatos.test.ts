import { describe, expect, it } from "vitest";
import { mandateChargeSchema, mandateInputSchema } from "./mandatos";
import { receiptLines, taxPaymentInputSchema } from "./tributos";

describe("mandatos (FR-050, FR-053)", () => {
  const ok = { cuentaId: "c", referenciaMandato: "MND-001", empresa: "Luz SA" };
  it("recorta espacios y exige referencia y empresa acotadas", () => {
    expect(
      mandateInputSchema.parse({ ...ok, referenciaMandato: "  MND-001 " }).referenciaMandato,
    ).toBe("MND-001");
    for (const bad of [
      { ...ok, cuentaId: "" },
      { ...ok, referenciaMandato: " " },
      { ...ok, referenciaMandato: "R".repeat(51) },
      { ...ok, empresa: "" },
      { ...ok, empresa: "E".repeat(101) },
    ]) {
      expect(mandateInputSchema.safeParse(bad).success).toBe(false);
    }
  });
  it("el cargo exige un importe entero positivo", () => {
    expect(mandateChargeSchema.safeParse({ importeCents: 4500 }).success).toBe(true);
    for (const bad of [
      { importeCents: 0 },
      { importeCents: -1 },
      { importeCents: 0.5 },
      { importeCents: "4500" },
      {},
    ]) {
      expect(mandateChargeSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe("tributos (FR-061, FR-064)", () => {
  const ok = { tributoId: "t", cuentaId: "c", referencia: "REF-123", importeCents: 8000 };
  it("referencia e importe libres, pero válidos", () => {
    expect(taxPaymentInputSchema.safeParse(ok).success).toBe(true);
    for (const bad of [
      { ...ok, referencia: "" },
      { ...ok, referencia: "R".repeat(51) },
      { ...ok, importeCents: 0 },
      { ...ok, importeCents: 80.5 },
      { ...ok, tributoId: "" },
    ]) {
      expect(taxPaymentInputSchema.safeParse(bad).success).toBe(false);
    }
  });
  it("el justificante lleva los datos del pago y es determinista; no incluye datos personales", () => {
    const d = {
      pagoId: "p1",
      operacionId: "o1",
      emisora: "IBI",
      ayto: "Sevilla",
      referencia: "REF-123",
      importeCents: 8000,
      iban: "ES1234",
      fecha: new Date("2026-12-15T10:00:00Z"),
    };
    const text = receiptLines(d).join("\n");
    for (const s of [
      "IBI",
      "Sevilla",
      "REF-123",
      "80,00 €",
      "ES1234",
      "2026-12-15 10:00 UTC",
      "o1",
      "p1",
    ])
      expect(text).toContain(s);
    expect(receiptLines(d)).toEqual(receiptLines({ ...d }));
    expect(text).not.toMatch(/@|DNI/i);
  });
});
