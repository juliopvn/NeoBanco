import { describe, expect, it } from "vitest";
import { closeBlockers, pageSchema, transferInputSchema } from "./cuentas";
import { generateIbanEs } from "./iban";
import { formatCents, parseEurosToCents } from "./money";

describe("cierre de cuenta (FR-013, BR-02)", () => {
  it.each([
    [0, 0, 0, 0],
    [1, 0, 0, 1],
    [0, 1, 0, 1],
    [0, 0, 1, 1],
    [5, 2, 3, 3],
  ])(
    "saldo %i, %i tarjetas, %i mandatos → %i bloqueos",
    (saldoCents, activeCards, activeMandates, n) => {
      expect(closeBlockers({ saldoCents, activeCards, activeMandates })).toHaveLength(n);
    },
  );
});

describe("paginación (03.1 §1)", () => {
  it("por defecto página 1, tamaño 10", () => {
    expect(pageSchema.parse({})).toEqual({ page: 1, size: 10 });
    expect(pageSchema.parse({ page: undefined, size: undefined })).toEqual({ page: 1, size: 10 });
  });
  it("acepta cadenas de la URL y rechaza 0, negativos, decimales y más de 100", () => {
    expect(pageSchema.parse({ page: "3", size: "100" })).toEqual({ page: 3, size: 100 });
    for (const bad of [
      { page: "0" },
      { page: "-1" },
      { page: "1.5" },
      { size: "101" },
      { size: "0" },
      { page: "abc" },
    ]) {
      expect(pageSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe("entrada de transferencia (FR-022–FR-025)", () => {
  const iban = generateIbanEs();
  it("normaliza espacios y minúsculas del IBAN", () => {
    const spaced = iban.replace(/(.{4})/g, "$1 ").toLowerCase();
    expect(
      transferInputSchema.parse({ origenId: "a", ibanDestino: spaced, importeCents: 100 })
        .ibanDestino,
    ).toBe(iban);
  });
  it("rechaza IBAN inválido, importe 0, negativo, decimal y no numérico", () => {
    const ok = { origenId: "a", ibanDestino: iban, importeCents: 100 };
    expect(transferInputSchema.safeParse(ok).success).toBe(true);
    for (const bad of [
      { ...ok, ibanDestino: "ES0000000000000000000000" },
      { ...ok, ibanDestino: "FR1420041010050500013M02606" },
      { ...ok, importeCents: 0 },
      { ...ok, importeCents: -5 },
      { ...ok, importeCents: 10.5 },
      { ...ok, importeCents: "100" },
      { ...ok, origenId: "" },
    ]) {
      expect(transferInputSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe("importes de pantalla sin flotantes (NFR-001)", () => {
  it.each([
    [0, "0,00 €"],
    [5, "0,05 €"],
    [2500, "25,00 €"],
    [123456, "1.234,56 €"],
    [100000000, "1.000.000,00 €"],
    [-250, "-2,50 €"],
  ])("formatCents(%i) = %s", (c, s) => expect(formatCents(c)).toBe(s));

  it.each([
    ["25", 2500],
    ["25,5", 2550],
    ["25.50", 2550],
    ["0,05", 5],
    [" 7 ", 700],
    ["1234,56", 123456],
    ["0.1", 10],
  ])("parseEurosToCents(%j) = %i", (s, c) => expect(parseEurosToCents(s)).toBe(c));

  it("rechaza lo que no es un importe", () => {
    for (const bad of [
      "",
      "abc",
      "1,234",
      "1.2.3",
      "-5",
      "1e3",
      "25,",
      ",5",
      "1 000",
      "1234567890",
    ]) {
      expect(parseEurosToCents(bad)).toBeNull();
    }
  });
  it("ida y vuelta: 0,29 € → 29 céntimos exactos (en flotante 0.29*100 = 28.999…)", () => {
    expect(parseEurosToCents("0,29")).toBe(29);
    expect(parseEurosToCents("1,15")).toBe(115);
  });
});
