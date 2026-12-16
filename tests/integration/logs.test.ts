import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/domain/auth";
import { auditCreate } from "@/domain/audit";
import { newId } from "@/domain/ids";
import { createUser, openAccount } from "@/infrastructure/accounts";
import { requestMagicLink } from "@/infrastructure/auth";
import { createCard, purchase, settleCredit } from "@/infrastructure/cards";
import { collections } from "@/infrastructure/collections";
import { handleStripeEvent, startDeposit } from "@/infrastructure/deposits";
import { acceptLoan, approveLoan, requestLoan } from "@/infrastructure/loans";
import { postOperation } from "@/infrastructure/ledger";
import { chargeMandate, createMandate } from "@/infrastructure/mandates";
import { createMailer } from "@/infrastructure/mailer";
import { createS3Storage } from "@/infrastructure/storage";
import { transfer } from "@/infrastructure/transfers";
import { payTributo } from "@/infrastructure/tributos";
import { verifyWebhook } from "@/infrastructure/stripe";
import { withdraw } from "@/infrastructure/withdrawals";
import { createTestDb, type TestDb } from "../helpers/db";
import { loadLocalEnv } from "../helpers/envExample";
import { fakeGateway, signedEvent, WEBHOOK_SECRET } from "../helpers/stripe";

const env = loadLocalEnv();
const s3 = createS3Storage({
  S3_ENDPOINT: env.S3_ENDPOINT!,
  S3_REGION: env.S3_REGION!,
  S3_ACCESS_KEY_ID: env.S3_ACCESS_KEY_ID!,
  S3_SECRET_ACCESS_KEY: env.S3_SECRET_ACCESS_KEY!,
  S3_BUCKET: env.S3_BUCKET!,
  S3_FORCE_PATH_STYLE: env.S3_FORCE_PATH_STYLE === "true",
});
const mailer = createMailer({
  EMAIL_PROVIDER: "smtp",
  EMAIL_FROM: "NeoBanco <no-reply@neobanco.local>",
  SMTP_HOST: env.SMTP_HOST ?? "localhost",
  SMTP_PORT: Number(env.SMTP_PORT ?? 1025),
  RESEND_API_KEY: "",
});

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

let lines: string[];
let spy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  lines = [];
  spy = vi.spyOn(console, "log").mockImplementation((s: string) => void lines.push(String(s)));
});
afterEach(() => spy.mockRestore());
const entries = () => lines.map((l) => JSON.parse(l) as Record<string, unknown>);
const opLines = () => entries().filter((e) => e.msg === "operación registrada");

let seq = 0;
const key = (p = "k") => `${p}-${++seq}`;
// Datos que JAMÁS pueden aparecer en un log
const DNI = "87654321Q";
const EMAIL = `logs.${Date.now()}@example.com`;
const PAN = "4111111111111111";

describe("los logs no filtran datos sensibles y llevan operacionId (NFR-007, NFR-011, REG-002)", () => {
  it("un recorrido con DNI, email, número de tarjeta y tokens por medio: 0 apariciones, y una línea por operación confirmada", async () => {
    const admin = await createUser(t.ctx, {
      nombre: "Admin",
      email: `admin.${Date.now()}@example.com`,
      role: "admin",
    });
    const adminS: SessionUser = { userId: admin._id, role: "admin" };
    const u = await createUser(t.ctx, { dni: DNI, nombre: "Ana", email: EMAIL, role: "usuario" });
    const ana: SessionUser = { userId: u._id, role: "usuario" };
    const cuenta = await openAccount(t.ctx, u._id);
    const otra = await openAccount(t.ctx, u._id);
    const ops: { tipo: string; operacionId: string; importe: number }[] = [];

    // magic link: el token viaja por email, no por el log
    await requestMagicLink(
      { db: t.db, mailer, appUrl: "http://localhost:3000", ttlMinutes: 15 },
      EMAIL,
    );

    // depósito (libro) y por webhook de Stripe
    const d = await postOperation(t.ctx, {
      idempotencyKey: key("d"),
      tipo: "deposito",
      concepto: `Depósito de ${DNI}`,
      actor: "system",
      legs: [{ accountId: cuenta._id, amountCents: 100000 }],
    });
    ops.push({ tipo: "deposito", operacionId: d.operacionId, importe: 100000 });
    const gw = fakeGateway();
    const dep = await startDeposit(
      t.ctx,
      gw,
      ana,
      { cuentaId: cuenta._id, importeCents: 5000 },
      "http://localhost:3000",
    );
    const session = dep.checkoutUrl.split("/").pop()!;
    const ev = signedEvent("checkout.session.completed", session, 5000);
    await handleStripeEvent(t.ctx, verifyWebhook(ev.payload, ev.signature, WEBHOOK_SECRET));

    // transferencia, retirada
    const tr = await transfer(
      t.ctx,
      ana,
      { origenId: cuenta._id, ibanDestino: otra.iban, importeCents: 2500 },
      key(),
    );
    ops.push({ tipo: "transferencia", operacionId: tr.operacionId, importe: 2500 });
    const wd = await withdraw(t.ctx, ana, { cuentaId: cuenta._id, importeCents: 1000 }, key());
    ops.push({ tipo: "retirada", operacionId: wd.operacionId, importe: 1000 });
    // un rechazo y una repetición no generan línea de operación
    await withdraw(t.ctx, ana, { cuentaId: cuenta._id, importeCents: 99_999_999 }, key()).catch(
      () => undefined,
    );
    const k = key("rep");
    await withdraw(t.ctx, ana, { cuentaId: cuenta._id, importeCents: 100 }, k).then((r) =>
      ops.push({ tipo: "retirada", operacionId: r.operacionId, importe: 100 }),
    );
    await withdraw(t.ctx, ana, { cuentaId: cuenta._id, importeCents: 100 }, k);

    // tarjeta: el número completo no existe en el sistema; el concepto lleva uno a propósito
    const debito = await createCard(t.ctx, ana, {
      cuentaId: cuenta._id,
      tipo: "debito",
      limiteCents: 50000,
    });
    const compra = await purchase(
      t.ctx,
      ana,
      debito._id,
      { concepto: `Tienda ${PAN} ${EMAIL}`, importeCents: 700 },
      key(),
    );
    ops.push({ tipo: "tarjeta", operacionId: compra.cuentaMovimiento!.operacionId, importe: 700 });
    const credito = await createCard(t.ctx, ana, {
      cuentaId: cuenta._id,
      tipo: "credito",
      limiteCents: 50000,
    });
    await purchase(t.ctx, ana, credito._id, { concepto: "Viaje", importeCents: 1200 }, key());
    const liq = await settleCredit(t.ctx, ana, credito._id, key());
    ops.push({ tipo: "tarjeta", operacionId: liq.operacionId, importe: 1200 });

    // mandato, tributo, préstamo
    const m = await createMandate(t.ctx, ana, {
      cuentaId: cuenta._id,
      referenciaMandato: `MND-${DNI}`,
      empresa: "Luz SA",
    });
    const ch = await chargeMandate(t.ctx, adminS, m._id, { importeCents: 300 }, key());
    ops.push({ tipo: "domiciliacion", operacionId: ch.operacionId, importe: 300 });
    const tributo = {
      _id: newId(),
      ...auditCreate("seed", new Date()),
      emisora: "IBI",
      ayto: "Sevilla",
    };
    await collections(t.db).tributo.insertOne(tributo);
    const pago = await payTributo(
      t.ctx,
      s3,
      ana,
      { tributoId: tributo._id, cuentaId: cuenta._id, referencia: `REF-${DNI}`, importeCents: 400 },
      key(),
    );
    const pagoMov = await collections(t.db).movimiento.findOne({ _id: pago.pago.movimiento_id });
    ops.push({ tipo: "tributo", operacionId: pagoMov!.operacionId, importe: 400 });
    const loan = await requestLoan(t.ctx, ana, {
      cuentaId: otra._id,
      cantidadCents: 20000,
      meses: 12,
      tipo: "coche",
    });
    await approveLoan(t.ctx, adminS, loan._id);
    const acc = await acceptLoan(t.ctx, ana, loan._id, key());
    ops.push({ tipo: "prestamo", operacionId: acc.operacionId, importe: 20000 });

    // 1) todo es JSON válido y lleva operacionId
    for (const e of entries()) expect(typeof e.operacionId).toBe("string");
    // 2) nada sensible en ninguna línea
    const out = lines.join("\n");
    for (const secret of [DNI, EMAIL, PAN, "4111 1111", "Bearer", "nb_session"])
      expect(out, secret).not.toContain(secret);
    expect(out).not.toMatch(/[A-Za-z0-9_-]{43}/); // ni un token de magic link (43 caracteres base64url)
    // 3) una línea por cada operación de dinero confirmada, con su operacionId, tipo e importe
    const logged = opLines();
    for (const op of ops) {
      const hit = logged.filter((l) => l.operacionId === op.operacionId);
      expect(hit, `${op.tipo} ${op.operacionId}`).toHaveLength(1);
      expect(hit[0]).toMatchObject({ tipo: op.tipo, importeCents: op.importe });
    }
    // el webhook de Stripe abonó 5000: su operación también quedó registrada
    expect(logged.some((l) => l.tipo === "deposito" && l.importeCents === 5000)).toBe(true);
    // no hay líneas de más: rechazos y repeticiones no registran operación
    expect(logged).toHaveLength(ops.length + 1);
  });
});
