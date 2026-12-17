import { describe, expect, it } from "vitest";
import {
  amortizationTable,
  canTransitionLoan,
  loanInputSchema,
  loanIsExpired,
  loanSummary,
  rejectInputSchema,
  safeFileName,
  validateDocument,
  DOC_MAX_BYTES,
  LOAN_MAX_CENTS,
  LOAN_MAX_MONTHS,
  type LoanState,
} from "./prestamos";

describe("transiciones (BR-05, FR-074)", () => {
  const all: LoanState[] = ["solicitado", "aprobado", "rechazado", "aceptado", "expirado"];
  const allowed = new Set([
    "solicitado>aprobado",
    "solicitado>rechazado",
    "aprobado>aceptado",
    "aprobado>expirado",
  ]);
  it("solo las cuatro transiciones válidas; el resto, prohibido (25 combinaciones)", () => {
    for (const from of all)
      for (const to of all) expect(canTransitionLoan(from, to)).toBe(allowed.has(`${from}>${to}`));
  });
});

describe("expiración (FR-077, BR-10)", () => {
  const t0 = new Date("2026-12-01T10:00:00.000Z");
  const at = (ms: number) => new Date(t0.getTime() + ms);
  const MIN = 60_000;
  const DAY = 24 * 60 * MIN;
  it.each([
    ["6 días 23 h 59 min", 7 * DAY - MIN, false],
    ["6 días 23 h 59 min 59,999 s", 7 * DAY - 1, false],
    ["7 días exactos", 7 * DAY, true],
    ["8 días", 8 * DAY, true],
  ])("aprobado hace %s → expirado=%s", (_n, ms, expected) =>
    expect(loanIsExpired(t0, at(ms))).toBe(expected),
  );
});

describe("solicitud (FR-070, límites v0.9)", () => {
  const ok = { cuentaId: "c", cantidadCents: 100000, meses: 24, tipo: "personal" };
  it("acepta los extremos y rechaza lo que se sale", () => {
    for (const good of [
      ok,
      { ...ok, cantidadCents: 1 },
      { ...ok, cantidadCents: LOAN_MAX_CENTS },
      { ...ok, meses: 1 },
      { ...ok, meses: LOAN_MAX_MONTHS },
    ]) {
      expect(loanInputSchema.safeParse(good).success).toBe(true);
    }
    for (const bad of [
      { ...ok, cantidadCents: 0 },
      { ...ok, cantidadCents: LOAN_MAX_CENTS + 1 },
      { ...ok, cantidadCents: 10.5 },
      { ...ok, cantidadCents: "1" },
      { ...ok, meses: 0 },
      { ...ok, meses: LOAN_MAX_MONTHS + 1 },
      { ...ok, meses: 2.5 },
      { ...ok, tipo: "yate" },
      { ...ok, cuentaId: "" },
    ]) {
      expect(loanInputSchema.safeParse(bad).success).toBe(false);
    }
  });
  it("el rechazo exige motivo", () => {
    expect(rejectInputSchema.parse({ motivo: "  Ingresos insuficientes " }).motivo).toBe(
      "Ingresos insuficientes",
    );
    for (const bad of [{}, { motivo: "" }, { motivo: "   " }, { motivo: "x".repeat(201) }])
      expect(rejectInputSchema.safeParse(bad).success).toBe(false);
  });
});

describe("TIN y cuadro de amortización (FR-078, BR-11)", () => {
  it.each([
    ["personal", 8],
    ["coche", 6],
    ["hipoteca", 3],
  ] as const)("TIN de %s = %i %%", (tipo, tin) =>
    expect(loanSummary(100000, 12, tipo).tinPercent).toBe(tin),
  );

  it("100000 céntimos, 12 meses, 8 %: cuota 8699 los meses 1–11, 8697 el 12, suma 104386, saldo final 0", () => {
    const rows = amortizationTable(100000, 12, 8);
    expect(rows).toHaveLength(12);
    expect(rows.slice(0, 11).every((r) => r.cuotaCents === 8699)).toBe(true);
    expect(rows[11]!.cuotaCents).toBe(8697);
    expect(rows.reduce((s, r) => s + r.cuotaCents, 0)).toBe(104386);
    expect(rows[11]!.saldoCents).toBe(0);
    const s = loanSummary(100000, 12, "personal");
    expect(s).toMatchObject({
      cuotaMensualCents: 8699,
      totalCents: 104386,
      totalInteresesCents: 4386,
    });
  });

  it("cada fila cuadra: cuota = intereses + capital, y el saldo baja exactamente en el capital; para todos los tipos y plazos", () => {
    for (const tin of [8, 6, 3]) {
      for (const months of [1, 2, 12, 24, 60, 240, 480]) {
        for (const principal of [1, 99, 100000, 12345678, 100_000_000]) {
          const rows = amortizationTable(principal, months, tin);
          let balance = principal;
          for (const r of rows) {
            expect(r.cuotaCents).toBe(r.interesesCents + r.capitalCents);
            expect(Number.isInteger(r.cuotaCents) && Number.isInteger(r.saldoCents)).toBe(true);
            balance -= r.capitalCents;
            expect(r.saldoCents).toBe(balance);
          }
          expect(rows.at(-1)!.saldoCents).toBe(0);
          expect(rows.reduce((s, r) => s + r.capitalCents, 0)).toBe(principal);
        }
      }
    }
  });
});

describe("documentos adjuntos (FR-079)", () => {
  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]);
  const v = (contentType: string, bytes: Uint8Array) => () =>
    validateDocument({ name: "x", contentType, bytes });
  it("acepta PDF, PNG y JPEG cuyo contenido coincide con su tipo", () => {
    expect(v("application/pdf", pdf)).not.toThrow();
    expect(v("image/png", png)).not.toThrow();
    expect(v("image/jpeg", jpg)).not.toThrow();
  });
  it("rechaza otro tipo, contenido que no coincide, vacío y más de 4 MB (4 MB justos sí)", () => {
    expect(v("text/plain", pdf)).toThrow();
    expect(v("application/pdf", png)).toThrow();
    expect(v("image/png", pdf)).toThrow();
    expect(v("application/pdf", new Uint8Array())).toThrow();
    const big = new Uint8Array(DOC_MAX_BYTES + 1);
    big.set(pdf);
    expect(v("application/pdf", big)).toThrow();
    expect(v("application/pdf", big.subarray(0, DOC_MAX_BYTES))).not.toThrow();
  });
  it("el nombre se limpia: sin rutas, comillas ni caracteres de control", () => {
    expect(safeFileName("../../etc/passwd")).toBe("passwd");
    expect(safeFileName("C:\\tmp\\nómina.pdf")).toBe("nómina.pdf");
    expect(safeFileName('a"b<c>.pdf')).toBe("abc.pdf");
    expect(safeFileName("\u0000\u0007.pdf")).toBe(".pdf");
    expect(safeFileName("   ")).toBe("documento");
    expect(safeFileName("x".repeat(300))).toHaveLength(100);
  });
});
