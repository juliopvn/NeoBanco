import Stripe from "stripe";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SessionUser } from "@/domain/auth";
import { depositoStripeSchema } from "@/domain/entities";
import { DomainError } from "@/domain/errors";
import { closeAccount, createUser, openAccount } from "@/infrastructure/accounts";
import { collections } from "@/infrastructure/collections";
import { handleStripeEvent, startDeposit } from "@/infrastructure/deposits";
import { verifyLedgerInvariant } from "@/infrastructure/invariants";
import { postOperation } from "@/infrastructure/ledger";
import { verifyWebhook } from "@/infrastructure/stripe";
import { withdraw } from "@/infrastructure/withdrawals";
import { createTestDb, fakeDni, fakeEmail, type TestDb } from "../helpers/db";
import { fakeGateway, signedEvent, WEBHOOK_SECRET } from "../helpers/stripe";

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
const saldo = async (id: string) =>
  (await collections(t.db).cuenta.findOne({ _id: id }))!.saldoCents;
const movs = (id: string) => collections(t.db).movimiento.find({ cuenta_id: id }).toArray();
const deposito = (sessionId: string) => collections(t.db).depositoStripe.findOne({ sessionId });

/** Depósito pendiente de `cents` sobre una cuenta nueva; devuelve la sesión de Stripe asociada. */
async function pendingDeposit(cents = 5000) {
  const u = await person();
  const cuenta = await openAccount(t.ctx, u.userId);
  const gw = fakeGateway();
  const r = await startDeposit(
    t.ctx,
    gw,
    u,
    { cuentaId: cuenta._id, importeCents: cents },
    "http://localhost:3000",
  );
  const sessionId = gw.calls.length ? r.checkoutUrl.split("/").pop()! : "";
  return { u, cuenta, gw, r, sessionId, cents };
}
/** Entrega un evento pasando por la verificación real de firma. */
async function deliver(type: string, sessionId: string, cents: number, o = {}) {
  const { payload, signature } = signedEvent(type, sessionId, cents, o);
  return handleStripeEvent(t.ctx, verifyWebhook(payload, signature, WEBHOOK_SECRET));
}

describe("iniciar depósito (FR-030)", () => {
  it("crea la sesión y un depositoStripe pendiente sin cambiar el saldo", async () => {
    const { cuenta, gw, r, sessionId } = await pendingDeposit(5000);
    expect(gw.calls).toHaveLength(1);
    expect(gw.calls[0]).toMatchObject({
      cuentaId: cuenta._id,
      importeCents: 5000,
      depositoId: r.depositoId,
      successUrl: `http://localhost:3000/cuentas/${cuenta._id}?deposito=ok`,
      cancelUrl: `http://localhost:3000/cuentas/${cuenta._id}?deposito=cancelado`,
    });
    const d = await deposito(sessionId);
    expect(d).toMatchObject({
      _id: r.depositoId,
      estado: "pendiente",
      importeCents: 5000,
      cuenta_id: cuenta._id,
    });
    expect(d!.movimiento_id).toBeUndefined();
    expect(await saldo(cuenta._id)).toBe(0);
    expect(await movs(cuenta._id)).toHaveLength(0);
  });

  it("rechaza cuenta ajena, cerrada e importes inválidos sin llamar a Stripe ni guardar nada", async () => {
    const ana = await person();
    const bruno = await person();
    const c = await openAccount(t.ctx, ana.userId);
    const gw = fakeGateway();
    const go = (u: SessionUser, body: unknown) => startDeposit(t.ctx, gw, u, body, "http://x");
    expect(await code(go(bruno, { cuentaId: c._id, importeCents: 100 }))).toBe("NOT_FOUND");
    for (const importeCents of [0, -5, 10.5, "100", 49]) {
      expect(await code(go(ana, { cuentaId: c._id, importeCents }))).toBe("VALIDATION_ERROR");
    }
    await closeAccount(t.ctx, ana, c._id);
    expect(await code(go(ana, { cuentaId: c._id, importeCents: 100 }))).toBe("ACCOUNT_CLOSED");
    expect(gw.calls).toHaveLength(0);
    expect(await collections(t.db).depositoStripe.countDocuments({ cuenta_id: c._id })).toBe(0);
  });

  it("importe mínimo de Stripe: 49 céntimos se rechaza sin llamar a Stripe; 50 se acepta", async () => {
    const u = await person();
    const c = await openAccount(t.ctx, u.userId);
    const gw = fakeGateway();
    const go = (importeCents: number) =>
      startDeposit(t.ctx, gw, u, { cuentaId: c._id, importeCents }, "http://x");
    expect(await code(go(49))).toBe("VALIDATION_ERROR");
    expect(gw.calls).toHaveLength(0);
    expect(await code(go(50))).toBe("OK");
    expect(gw.calls).toHaveLength(1);
  });

  it("si Stripe falla no queda ningún depósito pendiente", async () => {
    const u = await person();
    const c = await openAccount(t.ctx, u.userId);
    const broken = { createCheckoutSession: () => Promise.reject(new Error("Stripe caído")) };
    await expect(
      startDeposit(t.ctx, broken, u, { cuentaId: c._id, importeCents: 100 }, "http://x"),
    ).rejects.toThrow("Stripe caído");
    expect(await collections(t.db).depositoStripe.countDocuments({ cuenta_id: c._id })).toBe(0);
  });
});

describe("firma del webhook (FR-033)", () => {
  const ev = () => signedEvent("checkout.session.completed", "cs_test_x", 100);
  it("firma válida: devuelve el evento", () => {
    const { payload, signature } = ev();
    expect(verifyWebhook(payload, signature, WEBHOOK_SECRET).type).toBe(
      "checkout.session.completed",
    );
  });
  it.each([
    [
      "cuerpo alterado",
      (e: ReturnType<typeof ev>) => [e.payload.replace("100", "999999"), e.signature],
    ],
    [
      "otro secreto",
      () => {
        const o = signedEvent("checkout.session.completed", "cs_test_x", 100, {}, "whsec_otro");
        return [o.payload, o.signature];
      },
    ],
    ["firma ausente", (e: ReturnType<typeof ev>) => [e.payload, null]],
    ["firma basura", (e: ReturnType<typeof ev>) => [e.payload, "t=1,v1=abc"]],
    ["firma vacía", (e: ReturnType<typeof ev>) => [e.payload, ""]],
  ])("%s → INVALID_SIGNATURE", (_n, build) => {
    const [payload, sig] = build(ev()) as [string, string | null];
    try {
      verifyWebhook(payload, sig, WEBHOOK_SECRET);
      throw new Error("no debía aceptarse");
    } catch (e) {
      expect(e).toBeInstanceOf(DomainError);
      expect((e as DomainError).code).toBe("INVALID_SIGNATURE");
      expect((e as DomainError).http).toBe(400);
    }
  });
  it("una firma antigua (fuera de tolerancia) se rechaza", () => {
    const payload = ev().payload;
    const old = Stripe.webhooks.generateTestHeaderString({
      payload,
      secret: WEBHOOK_SECRET,
      timestamp: Math.floor(Date.now() / 1000) - 3600,
    });
    expect(() => verifyWebhook(payload, old, WEBHOOK_SECRET)).toThrow(DomainError);
  });
});

describe("abono por webhook (FR-031, FR-032, BR-08)", () => {
  it("el pago completado abona 5000 con un movimiento tipo deposito y marca el depósito", async () => {
    const { cuenta, sessionId, r } = await pendingDeposit(5000);
    expect(
      await deliver("checkout.session.completed", sessionId, 5000, { payment_intent: "pi_abc" }),
    ).toBe("abonado");
    expect(await saldo(cuenta._id)).toBe(5000);
    const [m] = await movs(cuenta._id);
    expect(m).toMatchObject({ tipo: "deposito", importeCents: 5000, saldoPosteriorCents: 5000 });
    expect(await deposito(sessionId)).toMatchObject({
      estado: "completado",
      paymentIntentId: "pi_abc",
      movimiento_id: m!._id,
      _id: r.depositoId,
    });
  });

  it("el mismo evento 3 veces seguidas y 8 a la vez abona una sola vez", async () => {
    const a = await pendingDeposit(5000);
    const out = [] as string[];
    for (let i = 0; i < 3; i++)
      out.push(await deliver("checkout.session.completed", a.sessionId, 5000));
    expect(out).toEqual(["abonado", "ya-procesado", "ya-procesado"]);
    expect(await saldo(a.cuenta._id)).toBe(5000);

    const b = await pendingDeposit(7000);
    const par = await Promise.all(
      Array.from({ length: 8 }, () => deliver("checkout.session.completed", b.sessionId, 7000)),
    );
    expect(par.filter((x) => x === "abonado").length).toBeGreaterThanOrEqual(1);
    expect(await saldo(b.cuenta._id)).toBe(7000);
    expect(await movs(b.cuenta._id)).toHaveLength(1);
    expect((await deposito(b.sessionId))!.estado).toBe("completado");
  });

  it("completed y async_payment_succeeded del mismo pago abonan una sola vez", async () => {
    const { cuenta, sessionId } = await pendingDeposit(3000);
    await deliver("checkout.session.completed", sessionId, 3000);
    await deliver("checkout.session.async_payment_succeeded", sessionId, 3000);
    expect(await saldo(cuenta._id)).toBe(3000);
  });

  it("pago asíncrono: completed con payment_status=unpaid no abona; async_payment_succeeded sí", async () => {
    const { cuenta, sessionId } = await pendingDeposit(4000);
    expect(
      await deliver("checkout.session.completed", sessionId, 4000, { payment_status: "unpaid" }),
    ).toBe("ignorado-impago");
    expect(await saldo(cuenta._id)).toBe(0);
    expect((await deposito(sessionId))!.estado).toBe("pendiente");
    expect(await deliver("checkout.session.async_payment_succeeded", sessionId, 4000)).toBe(
      "abonado",
    );
    expect(await saldo(cuenta._id)).toBe(4000);
  });

  it("async_payment_failed marca fallido; un completed posterior ya no abona", async () => {
    const { cuenta, sessionId } = await pendingDeposit(4000);
    expect(await deliver("checkout.session.async_payment_failed", sessionId, 4000)).toBe("fallido");
    expect((await deposito(sessionId))!.estado).toBe("fallido");
    expect(await deliver("checkout.session.completed", sessionId, 4000)).toBe("fallido");
    expect(await saldo(cuenta._id)).toBe(0);
  });

  it("sesión caducada sin pagar: el depósito pasa a fallido; una caducidad tardía no toca uno ya abonado", async () => {
    const abandonado = await pendingDeposit(2000);
    expect(
      await deliver("checkout.session.expired", abandonado.sessionId, 2000, {
        payment_status: "unpaid",
      }),
    ).toBe("fallido");
    expect((await deposito(abandonado.sessionId))!.estado).toBe("fallido");
    expect(await saldo(abandonado.cuenta._id)).toBe(0);

    const pagado = await pendingDeposit(2000);
    await deliver("checkout.session.completed", pagado.sessionId, 2000);
    await deliver("checkout.session.expired", pagado.sessionId, 2000, { payment_status: "unpaid" });
    expect((await deposito(pagado.sessionId))!.estado).toBe("completado");
    expect(await saldo(pagado.cuenta._id)).toBe(2000);
  });

  it("importe o moneda distintos a lo pedido: no se abona y el depósito queda fallido", async () => {
    const a = await pendingDeposit(5000);
    expect(
      await deliver("checkout.session.completed", a.sessionId, 5000, { amount_total: 50000 }),
    ).toBe("fallido");
    const b = await pendingDeposit(5000);
    expect(
      await deliver("checkout.session.completed", b.sessionId, 5000, { currency: "usd" }),
    ).toBe("fallido");
    expect(await saldo(a.cuenta._id)).toBe(0);
    expect(await saldo(b.cuenta._id)).toBe(0);
  });

  it("sesión desconocida, evento de otro tipo: se ignoran (200) sin efecto", async () => {
    expect(await deliver("checkout.session.completed", "cs_test_desconocida", 100)).toBe(
      "ignorado-sin-deposito",
    );
    expect(await deliver("payment_intent.created", "cs_test_x", 100)).toBe("ignorado-tipo");
  });

  it("cuenta cerrada tras iniciar el depósito: no se abona, queda fallido y no revienta el webhook", async () => {
    const { u, cuenta, sessionId } = await pendingDeposit(5000);
    await closeAccount(t.ctx, u, cuenta._id);
    expect(await deliver("checkout.session.completed", sessionId, 5000)).toBe("fallido");
    expect(await saldo(cuenta._id)).toBe(0);
    expect(await movs(cuenta._id)).toHaveLength(0);
  });

  it("si el proceso cayó tras abonar y antes de marcar, el reintento cierra la marca sin duplicar el abono", async () => {
    const { cuenta, sessionId, r } = await pendingDeposit(6000);
    await postOperation(t.ctx, {
      idempotencyKey: `stripe-deposito:${r.depositoId}`,
      tipo: "deposito",
      concepto: "Depósito con tarjeta (Stripe)",
      actor: "stripe",
      legs: [{ accountId: cuenta._id, amountCents: 6000 }],
    });
    expect((await deposito(sessionId))!.estado).toBe("pendiente");
    expect(await deliver("checkout.session.completed", sessionId, 6000)).toBe("abonado");
    expect(await saldo(cuenta._id)).toBe(6000);
    expect((await deposito(sessionId))!.estado).toBe("completado");
  });
});

describe("retiradas (FR-034, FR-035, FR-036)", () => {
  async function funded(cents = 10000) {
    const u = await person();
    const c = await openAccount(t.ctx, u.userId);
    await postOperation(t.ctx, {
      idempotencyKey: key("fund"),
      tipo: "deposito",
      concepto: "Depósito de prueba",
      actor: "system",
      legs: [{ accountId: c._id, amountCents: cents }],
    });
    return { u, c };
  }
  const wd = (u: SessionUser, cuentaId: string, importeCents: number, k = key("w")) =>
    withdraw(t.ctx, u, { cuentaId, importeCents }, k);

  it("retira 3000 de 10000: A=7000 con movimiento tipo retirada", async () => {
    const { u, c } = await funded();
    const r = await wd(u, c._id, 3000);
    expect(await saldo(c._id)).toBe(7000);
    expect(r.movements[0]).toMatchObject({
      tipo: "retirada",
      importeCents: -3000,
      saldoPosteriorCents: 7000,
    });
  });

  it.each([
    [10000, "OK"],
    [10001, "INSUFFICIENT_FUNDS"],
  ])("límite: retirar %i con saldo 10000 → %s", async (imp, expected) => {
    const { u, c } = await funded();
    expect(await code(wd(u, c._id, imp))).toBe(expected);
    expect(await saldo(c._id)).toBe(expected === "OK" ? 0 : 10000);
  });

  it("2 retiradas simultáneas de 6000 con saldo 10000: una pasa, otra no y A=4000", async () => {
    const { u, c } = await funded();
    const r = await Promise.all([code(wd(u, c._id, 6000)), code(wd(u, c._id, 6000))]);
    expect(r.sort()).toEqual(["INSUFFICIENT_FUNDS", "OK"]);
    expect(await saldo(c._id)).toBe(4000);
  });

  it("10 retiradas simultáneas de 3000 con saldo 10000: pasan 3 y quedan 1000", async () => {
    const { u, c } = await funded();
    const r = await Promise.all(Array.from({ length: 10 }, () => code(wd(u, c._id, 3000))));
    expect(r.filter((x) => x === "OK")).toHaveLength(3);
    expect(await saldo(c._id)).toBe(1000);
  });

  it("misma clave: un solo efecto; otra cuantía con la misma clave: conflicto", async () => {
    const { u, c } = await funded();
    const k = key("dup");
    await wd(u, c._id, 1000, k);
    expect((await wd(u, c._id, 1000, k)).replayed).toBe(true);
    expect(await saldo(c._id)).toBe(9000);
    expect(await code(wd(u, c._id, 2000, k))).toBe("IDEMPOTENCY_CONFLICT");
  });

  it("sin clave, importe inválido, cuenta ajena o cerrada: se rechaza sin cambios", async () => {
    const { u, c } = await funded();
    const otro = await person();
    expect(await code(withdraw(t.ctx, u, { cuentaId: c._id, importeCents: 100 }, ""))).toBe(
      "VALIDATION_ERROR",
    );
    for (const imp of [0, -1, 1.5]) expect(await code(wd(u, c._id, imp))).toBe("VALIDATION_ERROR");
    expect(await code(wd(otro, c._id, 100))).toBe("NOT_FOUND");
    expect(await saldo(c._id)).toBe(10000);
    await wd(u, c._id, 10000);
    await closeAccount(t.ctx, u, c._id);
    expect(await code(wd(u, c._id, 1))).toBe("ACCOUNT_CLOSED");
  });

  it("el invariante saldo == Σ movimientos se mantiene tras depósitos y retiradas", async () => {
    expect(await verifyLedgerInvariant(t.db)).toEqual([]);
  });
});

describe("sin datos de tarjeta de pago (REG-001)", () => {
  it("aunque el evento de Stripe traiga datos de tarjeta, solo se guarda lo del esquema y ningún número", async () => {
    const { sessionId, cuenta } = await pendingDeposit(5000);
    const payload = JSON.stringify({
      id: "evt_reg001",
      object: "event",
      api_version: "2026-11-18.endive",
      created: Math.floor(Date.now() / 1000),
      type: "checkout.session.completed",
      data: {
        object: {
          id: sessionId,
          object: "checkout.session",
          mode: "payment",
          payment_status: "paid",
          amount_total: 5000,
          currency: "eur",
          payment_intent: "pi_reg001",
          customer_details: { email: "titular@example.com", name: "Titular de Prueba" },
          payment_method_details: {
            card: {
              number: "4242424242424242",
              last4: "4242",
              exp_month: 12,
              exp_year: 2030,
              cvc: "123",
            },
          },
        },
      },
    });
    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
    await handleStripeEvent(t.ctx, verifyWebhook(payload, signature, WEBHOOK_SECRET));

    const doc = (await deposito(sessionId))!;
    expect(doc.estado).toBe("completado");
    expect(Object.keys(doc).sort()).toEqual(
      expect.arrayContaining(["_id", "cuenta_id", "sessionId", "importeCents", "estado"]),
    );
    const allowed = new Set(Object.keys(depositoStripeSchema.shape));
    expect(Object.keys(doc).filter((k) => !allowed.has(k))).toEqual([]);
    const stored = JSON.stringify([doc, ...(await movs(cuenta._id))]);
    for (const secreto of [
      "4242424242424242",
      "4242",
      "123",
      "titular@example.com",
      "Titular de Prueba",
    ]) {
      expect(stored, secreto).not.toContain(`"${secreto}"`);
    }
    expect(stored).not.toMatch(/\d{13,19}/);
  });
});
