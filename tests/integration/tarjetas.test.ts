import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SessionUser } from "@/domain/auth";
import { DomainError } from "@/domain/errors";
import { closeAccount, createUser, openAccount } from "@/infrastructure/accounts";
import {
  cancelCard,
  cardMovements,
  createCard,
  drawnCredit,
  listCards,
  purchase,
  settleCredit,
} from "@/infrastructure/cards";
import { collections } from "@/infrastructure/collections";
import { tarjetaDto } from "@/infrastructure/dto";
import { verifyLedgerInvariant } from "@/infrastructure/invariants";
import { postOperation } from "@/infrastructure/ledger";
import { looksLikeCardNumber } from "../helpers/cardNumbers";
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
async function fund(accountId: string, amountCents: number) {
  await postOperation(t.ctx, {
    idempotencyKey: key("fund"),
    tipo: "deposito",
    concepto: "Depósito de prueba",
    actor: "system",
    legs: [{ accountId, amountCents }],
  });
}
/** Usuario con una cuenta con `saldo` y una tarjeta. `now` fija el reloj de todas las operaciones. */
async function setup(
  tipo: "debito" | "credito",
  limiteCents: number,
  saldo = 10000,
  now?: () => Date,
) {
  const u = await person();
  const cuenta = await openAccount(t.ctx, u.userId);
  if (saldo) await fund(cuenta._id, saldo);
  const ctx = { ...t.ctx, ...(now ? { now } : {}) };
  const card = await createCard(ctx, u, { cuentaId: cuenta._id, tipo, limiteCents });
  const buy = (importeCents: number, k = key("buy"), concepto = "Supermercado") =>
    purchase(ctx, u, card._id, { concepto, importeCents }, k);
  return { u, cuenta, card, ctx, buy };
}
const saldo = async (id: string) =>
  (await collections(t.db).cuenta.findOne({ _id: id }))!.saldoCents;
const dispuesto = (cardId: string) => drawnCredit(t.db, cardId);
const tm = (cardId: string) =>
  collections(t.db).tarjetaMovimiento.find({ tarjeta_id: cardId }).toArray();

describe("alta de tarjeta (FR-040, FR-041, FR-042)", () => {
  it("débito con límite 5000 sobre A: queda asociada y activa; solo se conservan 4 dígitos", async () => {
    const { card, cuenta } = await setup("debito", 5000);
    expect(card).toMatchObject({
      cuenta_id: cuenta._id,
      tipo: "debito",
      estado: "activa",
      limiteCents: 5000,
    });
    expect(card.last4).toMatch(/^\d{4}$/);
    expect(looksLikeCardNumber(JSON.stringify(card))).toBe(false); // ningún número largo en el documento
    const dto = tarjetaDto(card, 0);
    expect(dto.numero).toBe(`•••• ${card.last4}`);
    expect(looksLikeCardNumber(JSON.stringify(dto))).toBe(false); // nada que parezca un número de tarjeta
    // el detector detecta de verdad un número de 16 dígitos aunque haya UUID alrededor
    expect(looksLikeCardNumber(`{"id":"${card._id}","numero":"4111111111111111"}`)).toBe(true);
  });

  it("sin límite, límite 0, negativo, decimal, texto o tipo inválido: VALIDATION_ERROR sin crear nada", async () => {
    const u = await person();
    const c = await openAccount(t.ctx, u.userId);
    const mk = (b: Record<string, unknown>) =>
      createCard(t.ctx, u, { cuentaId: c._id, tipo: "debito", limiteCents: 5000, ...b });
    for (const bad of [
      { limiteCents: undefined },
      { limiteCents: 0 },
      { limiteCents: -1 },
      { limiteCents: 10.5 },
      { limiteCents: "5000" },
      { tipo: "prepago" },
    ]) {
      expect(await code(mk(bad))).toBe("VALIDATION_ERROR");
    }
    expect(await collections(t.db).tarjeta.countDocuments({ cuenta_id: c._id })).toBe(0);
  });

  it("cuenta ajena: NOT_FOUND; cuenta cerrada: ACCOUNT_CLOSED", async () => {
    const ana = await person();
    const bruno = await person();
    const c = await openAccount(t.ctx, ana.userId);
    expect(
      await code(createCard(t.ctx, bruno, { cuentaId: c._id, tipo: "debito", limiteCents: 100 })),
    ).toBe("NOT_FOUND");
    await closeAccount(t.ctx, ana, c._id);
    expect(
      await code(createCard(t.ctx, ana, { cuentaId: c._id, tipo: "debito", limiteCents: 100 })),
    ).toBe("ACCOUNT_CLOSED");
  });

  it("listar: cada usuario ve solo sus tarjetas, con su consumo", async () => {
    const a = await setup("credito", 20000);
    const b = await setup("debito", 3000);
    await a.buy(1500);
    const mine = await listCards(t.ctx, a.u);
    expect(mine.map((i) => i.tarjeta._id)).toEqual([a.card._id]);
    expect(mine[0]!.consumoCents).toBe(1500);
    expect((await listCards(t.ctx, b.u)).map((i) => i.tarjeta._id)).toEqual([b.card._id]);
  });
});

describe("débito (FR-043, FR-044, FR-048)", () => {
  it("compra 'Supermercado' de 1500: crea el movimiento de tarjeta y carga la cuenta al instante", async () => {
    const { buy, cuenta, card } = await setup("debito", 5000, 10000);
    const r = await buy(1500);
    expect(r.movimiento).toMatchObject({
      tarjeta_id: card._id,
      importeCents: 1500,
      concepto: "Supermercado",
    });
    expect(r.cuentaMovimiento).toMatchObject({
      importeCents: -1500,
      tipo: "tarjeta",
      saldoPosteriorCents: 8500,
    });
    expect(r.movimiento.movimiento_id).toBe(r.cuentaMovimiento!._id);
    expect(r.cuentaMovimiento!.concepto).toContain(`•••• ${card.last4}`);
    expect(await saldo(cuenta._id)).toBe(8500);
  });

  it.each([
    [1000, "OK"],
    [1001, "CARD_LIMIT_EXCEEDED"],
  ])(
    "límite diario 5000, gastado hoy 4000, cuenta con 10000: compra %i → %s",
    async (imp, expected) => {
      const { buy, cuenta } = await setup("debito", 5000, 10000);
      await buy(4000);
      expect(await code(buy(imp))).toBe(expected);
      expect(await saldo(cuenta._id)).toBe(expected === "OK" ? 5000 : 6000);
    },
  );

  it("nuevo día (UTC): con 5000 gastados ayer, hoy se acepta otra de 5000; en el mismo día no", async () => {
    let now = new Date("2026-12-15T23:59:59.999Z");
    const { buy } = await setup("debito", 5000, 20000, () => now);
    await buy(5000);
    expect(await code(buy(1))).toBe("CARD_LIMIT_EXCEEDED"); // 23:59:59.999 sigue siendo el mismo día
    now = new Date("2026-12-16T00:00:00.000Z");
    expect(await code(buy(5000))).toBe("OK");
    expect(await code(buy(1))).toBe("CARD_LIMIT_EXCEEDED");
  });

  it("sin saldo: cuenta con 500, compra de 501 → INSUFFICIENT_FUNDS y no queda ningún movimiento", async () => {
    const { buy, cuenta, card } = await setup("debito", 5000, 500);
    const before = await collections(t.db).movimiento.countDocuments({ cuenta_id: cuenta._id });
    expect(await code(buy(501))).toBe("INSUFFICIENT_FUNDS");
    expect(await tm(card._id)).toHaveLength(0);
    expect(await collections(t.db).movimiento.countDocuments({ cuenta_id: cuenta._id })).toBe(
      before,
    );
    expect(await saldo(cuenta._id)).toBe(500);
  });

  it("10 compras simultáneas de 1000 con límite 5000: se aceptan exactamente 5", async () => {
    const { buy, cuenta, card } = await setup("debito", 5000, 100000);
    const r = await Promise.all(Array.from({ length: 10 }, () => code(buy(1000))));
    expect(r.filter((x) => x === "OK")).toHaveLength(5);
    expect(r.filter((x) => x === "CARD_LIMIT_EXCEEDED")).toHaveLength(5);
    expect((await tm(card._id)).reduce((s, m) => s + m.importeCents, 0)).toBe(5000);
    expect(await saldo(cuenta._id)).toBe(95000);
  });

  it("5 compras simultáneas de 1000 con solo 3000 en cuenta (límite alto): se aceptan 3 y el saldo no baja de 0", async () => {
    const { buy, cuenta } = await setup("debito", 100000, 3000);
    const r = await Promise.all(Array.from({ length: 5 }, () => code(buy(1000))));
    expect(r.filter((x) => x === "OK")).toHaveLength(3);
    expect(await saldo(cuenta._id)).toBe(0);
  });
});

describe("crédito (FR-045, FR-047)", () => {
  it("compras de 12000 y 8000 con límite 20000: dispuesto 20000 y el saldo de la cuenta no cambia", async () => {
    const { buy, cuenta, card } = await setup("credito", 20000, 10000);
    const r = await buy(12000);
    expect(r.cuentaMovimiento).toBeUndefined();
    expect(r.movimiento.movimiento_id).toBeUndefined();
    await buy(8000);
    expect(await dispuesto(card._id)).toBe(20000);
    expect(await saldo(cuenta._id)).toBe(10000);
    expect(
      await collections(t.db).movimiento.countDocuments({ cuenta_id: cuenta._id, tipo: "tarjeta" }),
    ).toBe(0);
  });

  it.each([
    [1000, "OK"],
    [1001, "CARD_LIMIT_EXCEEDED"],
  ])("límite 20000 y dispuesto 19000: compra %i → %s", async (imp, expected) => {
    const { buy, card } = await setup("credito", 20000, 0);
    await buy(19000);
    expect(await code(buy(imp))).toBe(expected);
    expect(await dispuesto(card._id)).toBe(expected === "OK" ? 20000 : 19000);
  });

  it("10 compras simultáneas de 3000 con límite 20000: se aceptan 6 y nunca se supera el límite", async () => {
    const { buy, card } = await setup("credito", 20000, 0);
    const r = await Promise.all(Array.from({ length: 10 }, () => code(buy(3000))));
    expect(r.filter((x) => x === "OK")).toHaveLength(6);
    expect(await dispuesto(card._id)).toBe(18000);
  });
});

describe("liquidación del crédito (FR-046, BR-12)", () => {
  it("dispuesto 8000 y cuenta con 10000: A=2000, dispuesto 0 y un movimiento de cuenta por 8000", async () => {
    const { buy, cuenta, card, u, ctx } = await setup("credito", 20000, 10000);
    await buy(5000);
    await buy(3000);
    const r = await settleCredit(ctx, u, card._id, key("liq"));
    expect(r.importeCents).toBe(8000);
    expect(await saldo(cuenta._id)).toBe(2000);
    expect(await dispuesto(card._id)).toBe(0);
    const [m] = await collections(t.db)
      .movimiento.find({ cuenta_id: cuenta._id, tipo: "tarjeta" })
      .toArray();
    expect(m).toMatchObject({ importeCents: -8000, operacionId: r.operacionId });
    expect((await tm(card._id)).every((x) => x.movimiento_id === m!._id)).toBe(true);
  });

  it("dispuesto 12000 y cuenta con 10000: INSUFFICIENT_FUNDS y ni la cuenta ni el dispuesto cambian", async () => {
    const { buy, cuenta, card, u, ctx } = await setup("credito", 20000, 10000);
    await buy(12000);
    expect(await code(settleCredit(ctx, u, card._id, key("liq")))).toBe("INSUFFICIENT_FUNDS");
    expect(await saldo(cuenta._id)).toBe(10000);
    expect(await dispuesto(card._id)).toBe(12000);
    expect((await tm(card._id))[0]!.movimiento_id).toBeUndefined();
  });

  it("tras liquidar, el límite queda libre; repetir con la misma clave no vuelve a cobrar; sin deuda, se rechaza", async () => {
    const { buy, cuenta, card, u, ctx } = await setup("credito", 20000, 40000);
    await buy(20000);
    expect(await code(buy(1))).toBe("CARD_LIMIT_EXCEEDED");
    const k = key("liq");
    const first = await settleCredit(ctx, u, card._id, k);
    const again = await settleCredit(ctx, u, card._id, k);
    expect(again).toMatchObject({ operacionId: first.operacionId, replayed: true });
    expect(await saldo(cuenta._id)).toBe(20000);
    expect(await code(buy(20000))).toBe("OK");
    expect(await code(settleCredit(ctx, u, card._id, key("liq")))).toBe("OK");
    expect(await code(settleCredit(ctx, u, card._id, key("liq")))).toBe("VALIDATION_ERROR"); // nada que liquidar
  });

  it("una tarjeta de débito no se liquida; sin clave o tarjeta ajena se rechaza", async () => {
    const d = await setup("debito", 1000);
    expect(await code(settleCredit(d.ctx, d.u, d.card._id, key("liq")))).toBe("VALIDATION_ERROR");
    const c = await setup("credito", 1000, 1000);
    await c.buy(100);
    expect(await code(settleCredit(c.ctx, c.u, c.card._id, ""))).toBe("VALIDATION_ERROR");
    expect(await code(settleCredit(c.ctx, d.u, c.card._id, key("liq")))).toBe("NOT_FOUND");
    expect(await dispuesto(c.card._id)).toBe(100);
  });

  it("compras y liquidación simultáneas: lo liquidado coincide exactamente con lo cobrado; nada queda marcado sin cobrar", async () => {
    for (let round = 0; round < 5; round++) {
      const { buy, cuenta, card, u, ctx } = await setup("credito", 100000, 100000);
      await buy(1000);
      const res = await Promise.all([
        ...Array.from({ length: 8 }, () => code(buy(500))),
        code(settleCredit(ctx, u, card._id, key("liq"))),
      ]);
      expect(res.slice(0, 8).every((x) => x === "OK")).toBe(true);
      const all = await tm(card._id);
      const liquidated = all.filter((m) => m.movimiento_id).reduce((s, m) => s + m.importeCents, 0);
      const charged = (
        await collections(t.db)
          .movimiento.find({ cuenta_id: cuenta._id, tipo: "tarjeta" })
          .toArray()
      ).reduce((s, m) => s - m.importeCents, 0);
      expect(liquidated).toBe(charged);
      expect(await dispuesto(card._id)).toBe(
        all.reduce((s, m) => s + m.importeCents, 0) - liquidated,
      );
      expect(await saldo(cuenta._id)).toBe(100000 - charged);
    }
  });
});

describe("idempotencia de las compras (03.1 §1)", () => {
  it("la misma clave tres veces seguidas y 8 a la vez: una sola compra y un solo cargo", async () => {
    const { buy, cuenta, card } = await setup("debito", 100000, 100000);
    const k = key("dup");
    const r = [await buy(700, k), await buy(700, k), await buy(700, k)];
    expect(r.map((x) => x.replayed)).toEqual([false, true, true]);
    expect(new Set(r.map((x) => x.movimiento._id)).size).toBe(1);
    const k2 = key("par");
    await Promise.all(Array.from({ length: 8 }, () => buy(300, k2)));
    expect(await tm(card._id)).toHaveLength(2);
    expect(await saldo(cuenta._id)).toBe(100000 - 700 - 300);
  });

  it("crédito: la misma clave no duplica el dispuesto; otro contenido con la misma clave es IDEMPOTENCY_CONFLICT", async () => {
    const { buy, card } = await setup("credito", 20000, 0);
    const k = key("dup");
    await buy(1000, k);
    await buy(1000, k);
    expect(await dispuesto(card._id)).toBe(1000);
    expect(await code(buy(2000, k))).toBe("IDEMPOTENCY_CONFLICT");
    expect(await code(buy(1000, k, "Otro comercio"))).toBe("IDEMPOTENCY_CONFLICT");
  });

  it("sin clave, importe inválido o concepto vacío: VALIDATION_ERROR sin efectos", async () => {
    const { buy, u, card, ctx, cuenta } = await setup("debito", 5000, 1000);
    expect(await code(purchase(ctx, u, card._id, { concepto: "x", importeCents: 100 }, ""))).toBe(
      "VALIDATION_ERROR",
    );
    for (const importeCents of [0, -1, 1.5, "100"])
      expect(await code(purchase(ctx, u, card._id, { concepto: "x", importeCents }, key()))).toBe(
        "VALIDATION_ERROR",
      );
    expect(
      await code(purchase(ctx, u, card._id, { concepto: "  ", importeCents: 100 }, key())),
    ).toBe("VALIDATION_ERROR");
    expect(await saldo(cuenta._id)).toBe(1000);
    expect(await code(buy(100))).toBe("OK");
  });

  it("tarjeta ajena: NOT_FOUND", async () => {
    const a = await setup("debito", 5000);
    const b = await person();
    expect(
      await code(purchase(t.ctx, b, a.card._id, { concepto: "x", importeCents: 100 }, key())),
    ).toBe("NOT_FOUND");
  });
});

describe("movimientos de tarjeta (FR-049)", () => {
  it("débito y crédito muestran todas sus compras, de la más reciente a la más antigua, paginadas", async () => {
    const d = await setup("debito", 100000, 100000);
    const c = await setup("credito", 100000, 0);
    for (let i = 1; i <= 12; i++) {
      await d.buy(i * 10);
      await c.buy(i * 10);
    }
    for (const x of [d, c]) {
      const p1 = await cardMovements(x.ctx, x.u, x.card._id, {});
      expect(p1.total).toBe(12);
      expect(p1.movimientos.map((m) => m.importeCents)).toEqual([
        120, 110, 100, 90, 80, 70, 60, 50, 40, 30,
      ]);
      const p2 = await cardMovements(x.ctx, x.u, x.card._id, { page: 2 });
      expect(p2.movimientos.map((m) => m.importeCents)).toEqual([20, 10]);
    }
    expect(await code(cardMovements(t.ctx, d.u, c.card._id))).toBe("NOT_FOUND");
  });
});

describe("cancelar tarjeta (v0.7)", () => {
  it("una tarjeta cancelada no admite compras ni liquidaciones; cancelar dos veces es una transición inválida", async () => {
    const { buy, card, u, ctx } = await setup("debito", 5000);
    expect((await cancelCard(ctx, u, card._id)).estado).toBe("cancelada");
    expect(await code(buy(100))).toBe("INVALID_TRANSITION");
    expect(await code(cancelCard(ctx, u, card._id))).toBe("INVALID_TRANSITION");
    expect(await code(cancelCard(ctx, await person(), card._id))).toBe("NOT_FOUND");
  });

  it("un crédito con dispuesto no se cancela hasta liquidarlo", async () => {
    const { buy, card, u, ctx } = await setup("credito", 20000, 10000);
    await buy(3000);
    expect(await code(cancelCard(ctx, u, card._id))).toBe("INVALID_TRANSITION");
    await settleCredit(ctx, u, card._id, key("liq"));
    expect(await code(cancelCard(ctx, u, card._id))).toBe("OK");
  });

  it("cancelar la tarjeta permite cerrar la cuenta (BR-02) cuando el saldo es 0", async () => {
    const { cuenta, card, u, ctx } = await setup("debito", 5000, 0);
    expect(await code(closeAccount(ctx, u, cuenta._id))).toBe("ACCOUNT_NOT_CLOSABLE");
    await cancelCard(ctx, u, card._id);
    expect(await code(closeAccount(ctx, u, cuenta._id))).toBe("OK");
  });

  it("compra y cancelación simultáneas: nunca queda una compra sobre una tarjeta cancelada", async () => {
    // Reloj fijo: todas las operaciones escriben el mismo `updatedAt`, el caso en que un bloqueo basado en `$set` no escribiría nada.
    const fixed = () => new Date("2026-12-15T10:00:00.000Z");
    for (let i = 0; i < 40; i++) {
      const { buy, card, u, ctx } = await setup("credito", 20000, 0, fixed);
      const [b, c] = await Promise.all([code(buy(1000)), code(cancelCard(ctx, u, card._id))]);
      const estado = (await collections(t.db).tarjeta.findOne({ _id: card._id }))!.estado;
      if (c === "OK")
        expect(b === "OK" ? "imposible: compra aceptada y deuda pendiente" : b).toBe(
          "INVALID_TRANSITION",
        );
      else expect(estado).toBe("activa");
    }
  });
});

describe("integridad", () => {
  it("al final, todas las cuentas cumplen saldo == Σ movimientos", async () => {
    expect(await verifyLedgerInvariant(t.db)).toEqual([]);
  });
});
