import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DomainError } from "@/domain/errors";
import { collections } from "@/infrastructure/collections";
import { createUser, openAccount } from "@/infrastructure/accounts";
import { verifyLedgerInvariant } from "@/infrastructure/invariants";
import { postOperation } from "@/infrastructure/ledger";
import { createTestDb, fakeDni, fakeEmail, type TestDb } from "../helpers/db";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

let seq = 0;
const key = (p = "k") => `${p}-${++seq}`;
async function newAccount() {
  const u = await createUser(t.ctx, {
    dni: fakeDni(),
    nombre: "Test",
    email: fakeEmail(),
    role: "usuario",
  });
  return openAccount(t.ctx, u._id);
}
/** Fondos por la vía legítima del libro (un depósito), nunca insertando saldos. */
async function fund(accountId: string, amountCents: number) {
  return postOperation(t.ctx, {
    idempotencyKey: key("fund"),
    tipo: "deposito",
    concepto: "Depósito de prueba",
    actor: "system",
    legs: [{ accountId, amountCents }],
  });
}
const withdraw = (accountId: string, amountCents: number, k = key("w")) =>
  postOperation(t.ctx, {
    idempotencyKey: k,
    tipo: "retirada",
    concepto: "Retirada",
    actor: "system",
    legs: [{ accountId, amountCents: -amountCents }],
  });
const transfer = (from: string, to: string, amountCents: number, k = key("t")) =>
  postOperation(t.ctx, {
    idempotencyKey: k,
    tipo: "transferencia",
    concepto: "Transferencia",
    actor: "system",
    legs: [
      { accountId: from, amountCents: -amountCents },
      { accountId: to, amountCents },
    ],
  });
const saldo = async (id: string) =>
  (await collections(t.db).cuenta.findOne({ _id: id }))!.saldoCents;
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "OK";
  } catch (e) {
    return e instanceof DomainError ? e.code : `OTRO:${String(e)}`;
  }
};

describe("libro contable: operaciones básicas", () => {
  it("un depósito y una transferencia dejan saldos y movimientos vinculados por operacionId", async () => {
    const [a, b] = [await newAccount(), await newAccount()];
    await fund(a._id, 10_000);
    const op = await transfer(a._id, b._id, 2_500);
    expect(await saldo(a._id)).toBe(7_500);
    expect(await saldo(b._id)).toBe(2_500);
    expect(op.movements.map((m) => m.importeCents).sort((x, y) => x - y)).toEqual([-2_500, 2_500]);
    expect(new Set(op.movements.map((m) => m.operacionId)).size).toBe(1);
    expect(op.movements.find((m) => m.cuenta_id === a._id)).toMatchObject({
      ifCargo: true,
      saldoPosteriorCents: 7_500,
    });
    expect(await verifyLedgerInvariant(t.db)).toEqual([]);
  });

  it("límite exacto de saldo: 10000 sí, 10001 no (BR-01)", async () => {
    const a = await newAccount();
    await fund(a._id, 10_000);
    expect(await code(withdraw(a._id, 10_001))).toBe("INSUFFICIENT_FUNDS");
    expect(await saldo(a._id)).toBe(10_000);
    expect(await code(withdraw(a._id, 10_000))).toBe("OK");
    expect(await saldo(a._id)).toBe(0);
  });

  it("un rechazo no deja movimientos ni cambia el saldo", async () => {
    const a = await newAccount();
    await fund(a._id, 500);
    const before = await collections(t.db).movimiento.countDocuments({ cuenta_id: a._id });
    expect(await code(withdraw(a._id, 501))).toBe("INSUFFICIENT_FUNDS");
    expect(await collections(t.db).movimiento.countDocuments({ cuenta_id: a._id })).toBe(before);
  });

  it("importes decimales o cero no llegan a Mongo", async () => {
    const a = await newAccount();
    for (const amountCents of [0, 0.5, -0.5, NaN]) {
      const c = await code(
        postOperation(t.ctx, {
          idempotencyKey: key(),
          tipo: "deposito",
          concepto: "x",
          actor: "system",
          legs: [{ accountId: a._id, amountCents }],
        }),
      );
      expect(c, String(amountCents)).toBe("VALIDATION_ERROR");
    }
  });
});

describe("atomicidad: si falla una pata, no queda nada (FR-026, NFR-002)", () => {
  it("el abono a una cuenta inexistente revierte el cargo ya aplicado", async () => {
    const a = await newAccount();
    await fund(a._id, 10_000);
    const movs = await collections(t.db).movimiento.countDocuments({});
    expect(await code(transfer(a._id, "no-existe", 2_500))).toBe("NOT_FOUND");
    expect(await saldo(a._id)).toBe(10_000);
    expect(await collections(t.db).movimiento.countDocuments({})).toBe(movs);
    expect((await collections(t.db).cuenta.findOne({ _id: a._id }))!.version).toBe(1); // solo el depósito
  });

  it("el abono a una cuenta cerrada revierte el cargo", async () => {
    const [a, b] = [await newAccount(), await newAccount()];
    await fund(a._id, 10_000);
    await collections(t.db).cuenta.updateOne({ _id: b._id }, { $set: { estado: "cerrada" } });
    expect(await code(transfer(a._id, b._id, 1_000))).toBe("ACCOUNT_CLOSED");
    expect(await saldo(a._id)).toBe(10_000);
    expect(await saldo(b._id)).toBe(0);
  });

  it("operar una cuenta cerrada se rechaza (FR-014)", async () => {
    const a = await newAccount();
    await fund(a._id, 100);
    await collections(t.db).cuenta.updateOne({ _id: a._id }, { $set: { estado: "cerrada" } });
    expect(await code(withdraw(a._id, 1))).toBe("ACCOUNT_CLOSED");
    expect(await code(fund(a._id, 100))).toBe("ACCOUNT_CLOSED");
  });
});

describe("idempotencia (FR-021, NFR-003)", () => {
  it("la misma clave tres veces seguidas = un solo efecto y la misma respuesta", async () => {
    const [a, b] = [await newAccount(), await newAccount()];
    await fund(a._id, 10_000);
    const k = key("dup");
    const r = [
      await transfer(a._id, b._id, 1_000, k),
      await transfer(a._id, b._id, 1_000, k),
      await transfer(a._id, b._id, 1_000, k),
    ];
    expect(r.map((x) => x.replayed)).toEqual([false, true, true]);
    expect(new Set(r.map((x) => x.operacionId)).size).toBe(1);
    expect(await saldo(a._id)).toBe(9_000);
    expect(await saldo(b._id)).toBe(1_000);
  });

  it("la misma clave enviada a la vez 10 veces = un solo efecto", async () => {
    const [a, b] = [await newAccount(), await newAccount()];
    await fund(a._id, 10_000);
    const k = key("par");
    const results = await Promise.all(
      Array.from({ length: 10 }, () => transfer(a._id, b._id, 1_000, k)),
    );
    expect(results.filter((x) => !x.replayed)).toHaveLength(1);
    expect(new Set(results.map((x) => x.operacionId)).size).toBe(1);
    expect(await saldo(a._id)).toBe(9_000);
    expect(await verifyLedgerInvariant(t.db)).toEqual([]);
  });

  it("la misma clave con otro contenido es IDEMPOTENCY_CONFLICT y no cambia nada", async () => {
    const [a, b] = [await newAccount(), await newAccount()];
    await fund(a._id, 10_000);
    const k = key("conf");
    await transfer(a._id, b._id, 1_000, k);
    expect(await code(transfer(a._id, b._id, 2_000, k))).toBe("IDEMPOTENCY_CONFLICT");
    expect(await saldo(a._id)).toBe(9_000);
  });

  it("repetir una operación rechazada no la convierte en aceptada (no queda registro)", async () => {
    const a = await newAccount();
    const k = key("rej");
    expect(await code(withdraw(a._id, 100, k))).toBe("INSUFFICIENT_FUNDS");
    await fund(a._id, 100);
    expect(await code(withdraw(a._id, 100, k))).toBe("OK"); // el rechazo no consumió la clave
  });
});

describe("concurrencia: nunca negativo (FR-027, FR-036)", () => {
  it("20 retiradas simultáneas de 3000 sobre 10000: se aceptan 3 y quedan 1000", async () => {
    const a = await newAccount();
    await fund(a._id, 10_000);
    const outcomes = await Promise.all(
      Array.from({ length: 20 }, () => code(withdraw(a._id, 3_000))),
    );
    expect(outcomes.filter((o) => o === "OK")).toHaveLength(3);
    expect(outcomes.filter((o) => o === "INSUFFICIENT_FUNDS")).toHaveLength(17);
    expect(await saldo(a._id)).toBe(1_000);
  });

  it("dos retiradas simultáneas de 6000 sobre 10000: pasa una sola", async () => {
    const a = await newAccount();
    await fund(a._id, 10_000);
    const outcomes = await Promise.all([withdraw(a._id, 6_000), withdraw(a._id, 6_000)].map(code));
    expect(outcomes.sort()).toEqual(["INSUFFICIENT_FUNDS", "OK"]);
    expect(await saldo(a._id)).toBe(4_000);
  });

  it("transferencias cruzadas simultáneas conservan el dinero total", async () => {
    const [a, b] = [await newAccount(), await newAccount()];
    await fund(a._id, 5_000);
    await fund(b._id, 5_000);
    await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        code(i % 2 ? transfer(a._id, b._id, 700) : transfer(b._id, a._id, 900)),
      ),
    );
    expect((await saldo(a._id)) + (await saldo(b._id))).toBe(10_000);
    expect(await saldo(a._id)).toBeGreaterThanOrEqual(0);
    expect(await saldo(b._id)).toBeGreaterThanOrEqual(0);
    expect(await verifyLedgerInvariant(t.db)).toEqual([]);
  });
});

describe("invariante saldo == Σ movimientos (NFR-004)", () => {
  it("se mantiene tras 300 operaciones aleatorias, aceptadas y rechazadas, en lotes concurrentes", async () => {
    let s = 20261215; // PRNG determinista (mulberry32)
    const rnd = () => {
      s = (s + 0x6d2b79f5) | 0;
      let x = Math.imul(s ^ (s >>> 15), 1 | s);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
    const accounts = await Promise.all([newAccount(), newAccount(), newAccount(), newAccount()]);
    const pick = () => accounts[Math.floor(rnd() * accounts.length)]!._id;
    let net = 0; // dinero que ha entrado menos el que ha salido, solo de operaciones aceptadas
    let rejected = 0;
    for (let batch = 0; batch < 30; batch++) {
      await Promise.all(
        Array.from({ length: 10 }, async () => {
          const amount = 1 + Math.floor(rnd() * 5_000);
          const kind = Math.floor(rnd() * 3);
          const a = pick();
          let b = pick();
          if (b === a) b = accounts.find((x) => x._id !== a)!._id;
          try {
            if (kind === 0) {
              await fund(a, amount);
              net += amount;
            } else if (kind === 1) {
              await withdraw(a, amount);
              net -= amount;
            } else await transfer(a, b, amount);
          } catch (e) {
            if (!(e instanceof DomainError && e.code === "INSUFFICIENT_FUNDS")) throw e;
            rejected += 1;
          }
        }),
      );
      expect(await verifyLedgerInvariant(t.db)).toEqual([]);
    }
    const total = (await Promise.all(accounts.map((x) => saldo(x._id)))).reduce((x, y) => x + y, 0);
    expect(total).toBe(net);
    expect(rejected).toBeGreaterThan(0); // el escenario realmente ejerce los rechazos
  });

  it("el verificador detecta un saldo alterado a mano (el test del test)", async () => {
    const a = await newAccount();
    await fund(a._id, 1_000);
    await collections(t.db).cuenta.updateOne({ _id: a._id }, { $inc: { saldoCents: 1 } });
    const v = await verifyLedgerInvariant(t.db);
    expect(
      v.some((x) => x.accountId === a._id && x.motivo === "saldo != suma de movimientos"),
    ).toBe(true);
    await collections(t.db).cuenta.updateOne({ _id: a._id }, { $inc: { saldoCents: -1 } });
  });
});
