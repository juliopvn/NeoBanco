import { describe, expect, it } from "vitest";
import { auditCreate, auditUpdate } from "./audit";
import { cuentaSchema, movimientoSchema, usuarioSchema } from "./entities";
import { DomainError } from "./errors";
import { generateIbanEs, ibanEsFromBban, isValidIbanEs } from "./iban";
import { parsePostOperationInput, requiredBalanceFor, sameLegs } from "./ledger";
import { amountCentsSchema, isCents, sumCents } from "./money";

const now = new Date("2026-12-15T10:00:00Z");
const audit = auditCreate("system", now);

describe("dinero en céntimos (NFR-001)", () => {
  it("rechaza decimales, NaN, Infinity y cadenas", () => {
    for (const bad of [0.1 + 0.2, 1.5, NaN, Infinity, "10", null, 2 ** 60]) {
      expect(amountCentsSchema.safeParse(bad).success, String(bad)).toBe(false);
    }
  });
  it("acepta enteros, incluidos negativos y cero", () => {
    for (const ok of [0, 1, -250, 100_000])
      expect(amountCentsSchema.safeParse(ok).success).toBe(true);
  });
  it("sumCents suma exacto y falla con no enteros o desbordamiento", () => {
    expect(sumCents([10, 20, -5])).toBe(25);
    expect(() => sumCents([0.1, 0.2])).toThrow(RangeError);
    expect(() => sumCents([Number.MAX_SAFE_INTEGER, 1])).toThrow(RangeError);
    expect(isCents(0.5)).toBe(false);
  });
});

describe("IBAN ES (FR-010, BR-09)", () => {
  it("valida el IBAN de referencia y rechaza control erróneo, longitud y país", () => {
    expect(isValidIbanEs("ES9121000418450200051332")).toBe(true);
    expect(isValidIbanEs("ES0021000418450200051332")).toBe(false);
    expect(isValidIbanEs("ES912100041845020005133")).toBe(false);
    expect(isValidIbanEs("FR9121000418450200051332")).toBe(false);
  });
  it("todo IBAN generado es válido y tiene 24 caracteres", () => {
    for (let i = 0; i < 200; i++) {
      const iban = generateIbanEs();
      expect(iban).toHaveLength(24);
      expect(isValidIbanEs(iban)).toBe(true);
    }
    expect(ibanEsFromBban("21000418450200051332")).toBe("ES9121000418450200051332");
    expect(() => ibanEsFromBban("123")).toThrow(RangeError);
  });
});

describe("entradas del libro (FR-020, FR-021)", () => {
  const valid = {
    idempotencyKey: "k1",
    tipo: "transferencia",
    concepto: "Alquiler",
    actor: "u1",
    legs: [
      { accountId: "A", amountCents: -2500 },
      { accountId: "B", amountCents: 2500 },
    ],
  };
  const code = (raw: unknown) => {
    try {
      parsePostOperationInput(raw);
    } catch (e) {
      return e instanceof DomainError ? e.code : "OTRO";
    }
    return "OK";
  };
  it("acepta una operación válida", () => expect(code(valid)).toBe("OK"));
  it.each([
    ["sin clave", { ...valid, idempotencyKey: "" }],
    ["sin patas", { ...valid, legs: [] }],
    ["importe 0", { ...valid, legs: [{ accountId: "A", amountCents: 0 }] }],
    ["importe decimal", { ...valid, legs: [{ accountId: "A", amountCents: -0.5 }] }],
    [
      "dos patas sobre la misma cuenta",
      {
        ...valid,
        legs: [
          { accountId: "A", amountCents: -1 },
          { accountId: "A", amountCents: 1 },
        ],
      },
    ],
    ["tipo desconocido", { ...valid, tipo: "bizum" }],
  ])("rechaza %s con VALIDATION_ERROR", (_n, raw) => expect(code(raw)).toBe("VALIDATION_ERROR"));

  it("sameLegs ignora el orden pero distingue importes y cuentas", () => {
    const a = [
      { accountId: "A", amountCents: -5 },
      { accountId: "B", amountCents: 5 },
    ];
    expect(sameLegs(a, [a[1]!, a[0]!])).toBe(true);
    expect(sameLegs(a, [{ accountId: "A", amountCents: -6 }, a[1]!])).toBe(false);
    expect(sameLegs(a, [a[0]!])).toBe(false);
  });
  it("requiredBalanceFor: un abono no exige saldo; un cargo exige el importe", () => {
    expect(requiredBalanceFor(500)).toBe(0);
    expect(requiredBalanceFor(-500)).toBe(500);
  });
});

describe("entidades y auditoría (FR-090)", () => {
  const cuenta = {
    _id: "c1",
    ...audit,
    usuario_id: "u1",
    iban: "ES9121000418450200051332",
    saldoCents: 0,
    fecha: now,
    estado: "abierta",
    version: 0,
  };
  it("una cuenta con saldo negativo o decimal no es válida (FR-027)", () => {
    expect(cuentaSchema.safeParse(cuenta).success).toBe(true);
    expect(cuentaSchema.safeParse({ ...cuenta, saldoCents: -1 }).success).toBe(false);
    expect(cuentaSchema.safeParse({ ...cuenta, saldoCents: 1.5 }).success).toBe(false);
    expect(cuentaSchema.safeParse({ ...cuenta, iban: "ES0021000418450200051332" }).success).toBe(
      false,
    );
  });
  it("sin auditoría no hay entidad", () => {
    const sinAuditoria: Record<string, unknown> = { ...cuenta };
    delete sinAuditoria.createdBy;
    expect(cuentaSchema.safeParse(sinAuditoria).success).toBe(false);
  });
  it("el movimiento exige coherencia entre ifCargo y el signo", () => {
    const mov = {
      _id: "m1",
      ...audit,
      cuenta_id: "c1",
      operacionId: "o1",
      idempotencyKey: "k",
      fecha: now,
      importeCents: -100,
      ifCargo: true,
      tipo: "retirada",
      concepto: "Cajero",
      saldoPosteriorCents: 900,
    };
    expect(movimientoSchema.safeParse(mov).success).toBe(true);
    expect(movimientoSchema.safeParse({ ...mov, ifCargo: false }).success).toBe(false);
    expect(movimientoSchema.safeParse({ ...mov, importeCents: 0 }).success).toBe(false);
  });
  it("usuario: email y DNI con formato", () => {
    const u = {
      _id: "u1",
      ...audit,
      dni: "12345678Z",
      nombre: "Ana",
      email: "ana@example.com",
      role: "usuario",
    };
    expect(usuarioSchema.safeParse(u).success).toBe(true);
    expect(usuarioSchema.safeParse({ ...u, email: "no-es-email" }).success).toBe(false);
    expect(usuarioSchema.safeParse({ ...u, dni: "123" }).success).toBe(false);
    expect(usuarioSchema.safeParse({ ...u, role: "root" }).success).toBe(false);
    // v0.4: el DNI es obligatorio salvo para el admin
    const sinDni = { ...u, dni: undefined };
    expect(usuarioSchema.safeParse(sinDni).success).toBe(false);
    expect(usuarioSchema.safeParse({ ...sinDni, role: "admin" }).success).toBe(true);
    expect(usuarioSchema.safeParse({ ...sinDni, role: "admin", dni: "123" }).success).toBe(false);
  });
  it("auditUpdate no toca created*", () => {
    expect(auditUpdate("u2", now)).toEqual({ updatedAt: now, updatedBy: "u2" });
  });
});
