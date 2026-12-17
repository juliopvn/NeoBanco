import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SessionUser } from "@/domain/auth";
import { newId } from "@/domain/ids";
import { DomainError } from "@/domain/errors";
import {
  closeAccount,
  createUser,
  getAccountDetail,
  listAccounts,
  openAccount,
} from "@/infrastructure/accounts";
import { cancelCard, createCard, listCards } from "@/infrastructure/cards";
import { collections } from "@/infrastructure/collections";
import { verifyLedgerInvariant } from "@/infrastructure/invariants";
import { cancelMandate, createMandate, listMandates } from "@/infrastructure/mandates";
import { postOperation } from "@/infrastructure/ledger";
import { transfer } from "@/infrastructure/transfers";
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
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "OK";
  } catch (e) {
    return e instanceof DomainError ? e.code : `OTRO:${String(e)}`;
  }
};

async function person(): Promise<SessionUser> {
  const u = await createUser(t.ctx, {
    dni: fakeDni(),
    nombre: "T",
    email: fakeEmail(),
    role: "usuario",
  });
  return { userId: u._id, role: "usuario" };
}
/** Fondos por la vía legítima del libro. */
async function fund(accountId: string, amountCents: number) {
  await postOperation(t.ctx, {
    idempotencyKey: key("fund"),
    tipo: "deposito",
    concepto: "Depósito de prueba",
    actor: "system",
    legs: [{ accountId, amountCents }],
  });
}
const saldo = async (id: string) =>
  (await collections(t.db).cuenta.findOne({ _id: id }))!.saldoCents;
const movs = (id: string) => collections(t.db).movimiento.find({ cuenta_id: id }).toArray();
const tr = (
  u: SessionUser,
  origenId: string,
  ibanDestino: string,
  importeCents: number,
  k = key("t"),
) => transfer(t.ctx, u, { origenId, ibanDestino, importeCents }, k);

describe("listar y detalle (FR-011, FR-012)", () => {
  it("Ana ve exactamente sus 2 cuentas, no la de Bruno", async () => {
    const ana = await person();
    const bruno = await person();
    const a1 = await openAccount(t.ctx, ana.userId);
    const a2 = await openAccount(t.ctx, ana.userId);
    await openAccount(t.ctx, bruno.userId);
    expect((await listAccounts(t.ctx, ana)).map((c) => c._id)).toEqual([a1._id, a2._id]);
    expect(await listAccounts(t.ctx, bruno)).toHaveLength(1);
  });

  it("25 movimientos, tamaño 10, página 3: 5 movimientos del más reciente al más antiguo", async () => {
    const ana = await person();
    const c = await openAccount(t.ctx, ana.userId);
    for (let i = 1; i <= 25; i++) await fund(c._id, i * 100);
    const p3 = await getAccountDetail(t.ctx, ana, c._id, { page: "3", size: "10" });
    expect(p3.total).toBe(25);
    expect(p3.pages).toBe(3);
    expect(p3.movimientos.map((m) => m.importeCents)).toEqual([500, 400, 300, 200, 100]);
    const p1 = await getAccountDetail(t.ctx, ana, c._id, {});
    expect(p1.movimientos.map((m) => m.importeCents)).toEqual([
      2500, 2400, 2300, 2200, 2100, 2000, 1900, 1800, 1700, 1600,
    ]);
    expect((await getAccountDetail(t.ctx, ana, c._id, { page: 4 })).movimientos).toEqual([]);
  });

  it("tamaño fuera de rango o página inválida: VALIDATION_ERROR", async () => {
    const ana = await person();
    const c = await openAccount(t.ctx, ana.userId);
    for (const q of [{ size: 101 }, { size: 0 }, { page: 0 }, { page: "x" }]) {
      expect(await code(getAccountDetail(t.ctx, ana, c._id, q))).toBe("VALIDATION_ERROR");
    }
  });

  it("la cuenta de otro usuario no se ve: NOT_FOUND", async () => {
    const ana = await person();
    const bruno = await person();
    const c = await openAccount(t.ctx, ana.userId);
    expect(await code(getAccountDetail(t.ctx, bruno, c._id))).toBe("NOT_FOUND");
  });
});

describe("cierre de cuenta (FR-013, FR-014)", () => {
  async function accountWith(saldoC: number, tarj: number, man: number) {
    const u = await person();
    const c = await openAccount(t.ctx, u.userId);
    if (saldoC) await fund(c._id, saldoC);
    // Tarjetas y mandatos por sus servicios reales, no insertados a mano.
    for (let i = 0; i < tarj; i++)
      await createCard(t.ctx, u, { cuentaId: c._id, tipo: "debito", limiteCents: 1000 });
    for (let i = 0; i < man; i++) {
      await createMandate(t.ctx, u, {
        cuentaId: c._id,
        referenciaMandato: `M-${newId()}`,
        empresa: "Luz SA",
      });
    }
    return { u, c };
  }

  it.each([
    [0, 0, 0, "OK"],
    [1, 0, 0, "ACCOUNT_NOT_CLOSABLE"],
    [0, 1, 0, "ACCOUNT_NOT_CLOSABLE"],
    [0, 0, 1, "ACCOUNT_NOT_CLOSABLE"],
  ])("saldo %i, %i tarjetas, %i mandatos → %s", async (s, tj, m, expected) => {
    const { u, c } = await accountWith(s, tj, m);
    expect(await code(closeAccount(t.ctx, u, c._id))).toBe(expected);
    expect((await collections(t.db).cuenta.findOne({ _id: c._id }))!.estado).toBe(
      expected === "OK" ? "cerrada" : "abierta",
    );
  });

  it("tarjetas o mandatos cancelados no bloquean el cierre", async () => {
    const { u, c } = await accountWith(0, 1, 1);
    const tarjeta = (await listCards(t.ctx, u))[0]!.tarjeta;
    const mandato = (await listMandates(t.ctx, u))[0]!.mandato;
    expect(await code(closeAccount(t.ctx, u, c._id))).toBe("ACCOUNT_NOT_CLOSABLE");
    await cancelCard(t.ctx, u, tarjeta._id);
    expect(await code(closeAccount(t.ctx, u, c._id))).toBe("ACCOUNT_NOT_CLOSABLE"); // el mandato sigue activo
    await cancelMandate(t.ctx, u, mandato._id);
    expect(await code(closeAccount(t.ctx, u, c._id))).toBe("OK");
  });

  it("cerrar dos veces o una cuenta ajena se rechaza", async () => {
    const { u, c } = await accountWith(0, 0, 0);
    await closeAccount(t.ctx, u, c._id);
    expect(await code(closeAccount(t.ctx, u, c._id))).toBe("ACCOUNT_CLOSED");
    const otro = await person();
    const { c: c2 } = await accountWith(0, 0, 0);
    expect(await code(closeAccount(t.ctx, otro, c2._id))).toBe("NOT_FOUND");
  });

  it("una cuenta cerrada rechaza depósito, retirada y transferencia sin crear movimientos", async () => {
    const { u, c } = await accountWith(0, 0, 0);
    const otra = await openAccount(t.ctx, u.userId);
    await fund(otra._id, 5000);
    await closeAccount(t.ctx, u, c._id);
    const before = (await movs(c._id)).length;
    const op = (amountCents: number, tipo: "deposito" | "retirada") =>
      postOperation(t.ctx, {
        idempotencyKey: key("x"),
        tipo,
        concepto: "x",
        actor: "t",
        legs: [{ accountId: c._id, amountCents }],
      });
    expect(await code(op(100, "deposito"))).toBe("ACCOUNT_CLOSED");
    expect(await code(op(-100, "retirada"))).toBe("ACCOUNT_CLOSED");
    expect(await code(tr(u, otra._id, c.iban, 100))).toBe("ACCOUNT_CLOSED");
    expect(await code(tr(u, c._id, otra.iban, 100))).toBe("ACCOUNT_CLOSED");
    expect((await movs(c._id)).length).toBe(before);
    expect(await saldo(otra._id)).toBe(5000);
  });

  it("carrera: un depósito concurrente al cierre nunca deja una cuenta cerrada con saldo", async () => {
    for (let i = 0; i < 15; i++) {
      const { u, c } = await accountWith(0, 0, 0);
      const [closed, dep] = await Promise.all([
        code(closeAccount(t.ctx, u, c._id)),
        code(
          postOperation(t.ctx, {
            idempotencyKey: key("race"),
            tipo: "deposito",
            concepto: "x",
            actor: "t",
            legs: [{ accountId: c._id, amountCents: 700 }],
          }),
        ),
      ]);
      const doc = (await collections(t.db).cuenta.findOne({ _id: c._id }))!;
      if (doc.estado === "cerrada") expect(doc.saldoCents).toBe(0);
      else expect(closed).not.toBe("OK");
      if (dep === "OK") expect(doc.saldoCents).toBe(700);
    }
  });
});

describe("transferencias (FR-022–FR-026)", () => {
  async function pair(balanceA = 10000) {
    const ana = await person();
    const bruno = await person();
    const a = await openAccount(t.ctx, ana.userId);
    const b = await openAccount(t.ctx, bruno.userId);
    if (balanceA) await fund(a._id, balanceA);
    return { ana, bruno, a, b };
  }

  it("interna: A=7500, B=2500 y ambos movimientos comparten operacionId", async () => {
    const { ana, a, b } = await pair();
    const r = await tr(ana, a._id, b.iban, 2500);
    expect(r.kind).toBe("interna");
    expect([await saldo(a._id), await saldo(b._id)]).toEqual([7500, 2500]);
    const ma = (await movs(a._id)).find((m) => m.tipo === "transferencia")!;
    const mb = (await movs(b._id))[0]!;
    expect(ma.operacionId).toBe(mb.operacionId);
    expect([ma.importeCents, mb.importeCents]).toEqual([-2500, 2500]);
    expect(r.movements.map((m) => m.cuenta_id)).toEqual([a._id]); // no se expone el movimiento del destinatario
  });

  it("entre dos cuentas del mismo usuario también es interna", async () => {
    const { ana, a } = await pair();
    const a2 = await openAccount(t.ctx, ana.userId);
    expect((await tr(ana, a._id, a2.iban, 100)).kind).toBe("interna");
    expect(await saldo(a2._id)).toBe(100);
  });

  it("externa simulada: baja 1000 y solo existe el cargo", async () => {
    const { ana, a } = await pair();
    const { generateIbanEs } = await import("@/domain/iban");
    const r = await tr(ana, a._id, generateIbanEs(), 1000);
    expect(r.kind).toBe("externa");
    expect(await saldo(a._id)).toBe(9000);
    const all = await collections(t.db).movimiento.find({ operacionId: r.operacionId }).toArray();
    expect(all).toHaveLength(1);
    expect(all[0]!.importeCents).toBe(-1000);
  });

  it.each([
    [9999, "OK"],
    [10000, "OK"],
    [10001, "INSUFFICIENT_FUNDS"],
  ])("límite de saldo: transferir %i desde 10000 → %s", async (imp, expected) => {
    const { ana, a, b } = await pair();
    expect(await code(tr(ana, a._id, b.iban, imp))).toBe(expected);
    expect(await saldo(a._id)).toBe(expected === "OK" ? 10000 - imp : 10000);
  });

  it("mismo origen y destino: SAME_ACCOUNT (también con el IBAN con espacios y en minúsculas)", async () => {
    const { ana, a } = await pair();
    expect(await code(tr(ana, a._id, a.iban, 100))).toBe("SAME_ACCOUNT");
    expect(await code(tr(ana, a._id, a.iban.replace(/(.{4})/g, "$1 ").toLowerCase(), 100))).toBe(
      "SAME_ACCOUNT",
    );
    expect(await saldo(a._id)).toBe(10000);
  });

  it("fallo del abono: el cargo se revierte (destino cerrado)", async () => {
    const { ana, bruno, a, b } = await pair();
    await closeAccount(t.ctx, bruno, b._id);
    const before = (await movs(a._id)).length;
    expect(await code(tr(ana, a._id, b.iban, 2500))).toBe("ACCOUNT_CLOSED");
    expect(await saldo(a._id)).toBe(10000);
    expect((await movs(a._id)).length).toBe(before);
  });

  it("doble envío con la misma clave: un solo efecto y la misma respuesta", async () => {
    const { ana, a, b } = await pair();
    const k = key("dup");
    const r1 = await tr(ana, a._id, b.iban, 2500, k);
    const r2 = await tr(ana, a._id, b.iban, 2500, k);
    expect(r2.replayed).toBe(true);
    expect(r2.operacionId).toBe(r1.operacionId);
    expect(await saldo(a._id)).toBe(7500);
    const par = await Promise.all(
      Array.from({ length: 8 }, () => tr(ana, a._id, b.iban, 100, "paralela")),
    );
    expect(new Set(par.map((r) => r.operacionId)).size).toBe(1);
    expect(await saldo(a._id)).toBe(7400);
  });

  it("misma clave con otro importe o destino: IDEMPOTENCY_CONFLICT sin cambios", async () => {
    const { ana, a, b } = await pair();
    const k = key("conf");
    await tr(ana, a._id, b.iban, 100, k);
    expect(await code(tr(ana, a._id, b.iban, 200, k))).toBe("IDEMPOTENCY_CONFLICT");
    expect(await saldo(a._id)).toBe(9900);
  });

  it("la clave se aísla por usuario: Bruno puede usar la misma clave que Ana", async () => {
    const { ana, bruno, a, b } = await pair();
    await fund(b._id, 500);
    await tr(ana, a._id, b.iban, 100, "compartida");
    expect(await code(tr(bruno, b._id, a.iban, 50, "compartida"))).toBe("OK");
  });

  it("sin clave de idempotencia, IBAN inválido, importe inválido: VALIDATION_ERROR sin efectos", async () => {
    const { ana, a, b } = await pair();
    expect(
      await code(
        transfer(t.ctx, ana, { origenId: a._id, ibanDestino: b.iban, importeCents: 100 }, ""),
      ),
    ).toBe("VALIDATION_ERROR");
    expect(await code(tr(ana, a._id, "ES0000000000000000000000", 100))).toBe("VALIDATION_ERROR");
    for (const imp of [0, -100, 10.5, Number.NaN]) {
      expect(await code(tr(ana, a._id, b.iban, imp))).toBe("VALIDATION_ERROR");
    }
    expect(await saldo(a._id)).toBe(10000);
  });

  it("no se puede transferir desde la cuenta de otro: NOT_FOUND y nada cambia", async () => {
    const { bruno, a, b } = await pair();
    expect(await code(tr(bruno, a._id, b.iban, 100))).toBe("NOT_FOUND");
    expect(await saldo(a._id)).toBe(10000);
  });

  it("5 transferencias concurrentes de 3000 sobre 10000: se aceptan 3 y quedan 1000", async () => {
    const { ana, a, b } = await pair();
    const r = await Promise.all(
      Array.from({ length: 5 }, (_, i) => code(tr(ana, a._id, b.iban, 3000, `c${i}-${seq++}`))),
    );
    expect(r.filter((x) => x === "OK")).toHaveLength(3);
    expect(r.filter((x) => x === "INSUFFICIENT_FUNDS")).toHaveLength(2);
    expect([await saldo(a._id), await saldo(b._id)]).toEqual([1000, 9000]);
  });

  it("al final, todas las cuentas cumplen saldo == Σ movimientos", async () => {
    expect(await verifyLedgerInvariant(t.db)).toEqual([]);
  });
});
