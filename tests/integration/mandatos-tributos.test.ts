import { PDFDocument } from "pdf-lib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SessionUser } from "@/domain/auth";
import { auditCreate } from "@/domain/audit";
import { DomainError } from "@/domain/errors";
import { newId } from "@/domain/ids";
import { closeAccount, createUser, openAccount } from "@/infrastructure/accounts";
import { collections } from "@/infrastructure/collections";
import { verifyLedgerInvariant } from "@/infrastructure/invariants";
import { postOperation } from "@/infrastructure/ledger";
import {
  cancelMandate,
  chargeMandate,
  createMandate,
  listMandates,
} from "@/infrastructure/mandates";
import { createS3Storage, type ObjectStorage } from "@/infrastructure/storage";
import { getReceipt, listPayments, listTributos, payTributo } from "@/infrastructure/tributos";
import { createTestDb, fakeDni, fakeEmail, type TestDb } from "../helpers/db";
import { loadLocalEnv } from "../helpers/envExample";
import { pdfHasText } from "../helpers/pdf";

const env = loadLocalEnv();
const s3 = createS3Storage({
  S3_ENDPOINT: env.S3_ENDPOINT!,
  S3_REGION: env.S3_REGION!,
  S3_ACCESS_KEY_ID: env.S3_ACCESS_KEY_ID!,
  S3_SECRET_ACCESS_KEY: env.S3_SECRET_ACCESS_KEY!,
  S3_BUCKET: env.S3_BUCKET!,
  S3_FORCE_PATH_STYLE: env.S3_FORCE_PATH_STYLE === "true",
});
/** Almacenamiento caído: toda operación falla. */
const downStorage: ObjectStorage = {
  put: () => Promise.reject(new Error("S3 caído")),
  get: () => Promise.reject(new Error("S3 caído")),
  remove: () => Promise.reject(new Error("S3 caído")),
};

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
const emails = new Map<string, string>();
async function person(role: "usuario" | "admin" = "usuario"): Promise<SessionUser> {
  const email = fakeEmail();
  const u = await createUser(t.ctx, {
    ...(role === "usuario" ? { dni: fakeDni() } : {}),
    nombre: "T",
    email,
    role,
  });
  emails.set(u._id, email);
  return { userId: u._id, role };
}
async function accountWith(u: SessionUser, cents: number) {
  const c = await openAccount(t.ctx, u.userId);
  if (cents) {
    await postOperation(t.ctx, {
      idempotencyKey: key("fund"),
      tipo: "deposito",
      concepto: "Depósito de prueba",
      actor: "system",
      legs: [{ accountId: c._id, amountCents: cents }],
    });
  }
  return c;
}
const saldo = async (id: string) =>
  (await collections(t.db).cuenta.findOne({ _id: id }))!.saldoCents;
const movs = (id: string) => collections(t.db).movimiento.find({ cuenta_id: id }).toArray();
async function tributo(emisora = "Agencia Tributaria Municipal", ayto = "Ayuntamiento de Sevilla") {
  const doc = { _id: newId(), ...auditCreate("seed", new Date()), emisora, ayto };
  await collections(t.db).tributo.insertOne(doc);
  return doc;
}
const asText = (bytes: Uint8Array) => Buffer.from(bytes).toString("latin1");
const hasText = pdfHasText;

describe("mandatos (FR-050, FR-051, FR-052)", () => {
  it("crea 'MND-001' de 'Luz SA' sobre A: activo, asociado y con fecha de alta del sistema", async () => {
    const ana = await person();
    const a = await accountWith(ana, 0);
    const at = new Date("2026-12-15T10:30:00Z");
    const m = await createMandate({ ...t.ctx, now: () => at }, ana, {
      cuentaId: a._id,
      referenciaMandato: `MND-${key()}`,
      empresa: "Luz SA",
    });
    expect(m).toMatchObject({ cuenta_id: a._id, estado: "activa", empresa: "Luz SA", fecha: at });
  });

  it("listar: cada mandato muestra el IBAN de su cuenta y nadie ve los de otro", async () => {
    const ana = await person();
    const bruno = await person();
    const a = await accountWith(ana, 0);
    const b = await accountWith(bruno, 0);
    await createMandate(t.ctx, ana, {
      cuentaId: a._id,
      referenciaMandato: key("R"),
      empresa: "Luz SA",
    });
    await createMandate(t.ctx, bruno, {
      cuentaId: b._id,
      referenciaMandato: key("R"),
      empresa: "Agua SA",
    });
    const mine = await listMandates(t.ctx, ana);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ iban: a.iban });
    expect((await listMandates(t.ctx, bruno))[0]!.iban).toBe(b.iban);
  });

  it("referencia repetida (incluso de otro usuario), vacía o larga; cuenta ajena o cerrada: se rechaza sin crear nada", async () => {
    const ana = await person();
    const bruno = await person();
    const a = await accountWith(ana, 0);
    const b = await accountWith(bruno, 0);
    const ref = key("DUP");
    await createMandate(t.ctx, ana, { cuentaId: a._id, referenciaMandato: ref, empresa: "Luz SA" });
    const mk = (u: SessionUser, cuentaId: string, referenciaMandato: string, empresa = "X") =>
      createMandate(t.ctx, u, { cuentaId, referenciaMandato, empresa });
    expect(await code(mk(bruno, b._id, ref))).toBe("VALIDATION_ERROR");
    for (const [r, e] of [
      ["", "X"],
      ["   ", "X"],
      ["R".repeat(51), "X"],
      [key(), ""],
      [key(), "E".repeat(101)],
    ] as const) {
      expect(await code(mk(ana, a._id, r, e))).toBe("VALIDATION_ERROR");
    }
    expect(await code(mk(bruno, a._id, key()))).toBe("NOT_FOUND");
    await closeAccount(t.ctx, bruno, b._id);
    expect(await code(mk(bruno, b._id, key()))).toBe("ACCOUNT_CLOSED");
    expect(
      await collections(t.db).domiciliacion.countDocuments({ cuenta_id: { $in: [a._id, b._id] } }),
    ).toBe(1);
  });

  it("cancelar: estado cancelada; dos veces es transición inválida; el mandato ajeno no existe; con mandato activo la cuenta no se cierra", async () => {
    const ana = await person();
    const a = await accountWith(ana, 0);
    const m = await createMandate(t.ctx, ana, {
      cuentaId: a._id,
      referenciaMandato: key("R"),
      empresa: "Luz SA",
    });
    expect(await code(closeAccount(t.ctx, ana, a._id))).toBe("ACCOUNT_NOT_CLOSABLE");
    expect(await code(cancelMandate(t.ctx, await person(), m._id))).toBe("NOT_FOUND");
    expect((await cancelMandate(t.ctx, ana, m._id)).estado).toBe("cancelada");
    expect(await code(cancelMandate(t.ctx, ana, m._id))).toBe("INVALID_TRANSITION");
    expect(await code(closeAccount(t.ctx, ana, a._id))).toBe("OK");
  });
});

describe("cargo de mandato (FR-053, FR-054, FR-055)", () => {
  async function mandate(cents = 10000) {
    const ana = await person();
    const admin = await person("admin");
    const a = await accountWith(ana, cents);
    const m = await createMandate(t.ctx, ana, {
      cuentaId: a._id,
      referenciaMandato: key("MND"),
      empresa: "Luz SA",
    });
    return { ana, admin, a, m };
  }
  const charge = (admin: SessionUser, id: string, importeCents: number, k = key("c")) =>
    chargeMandate(t.ctx, admin, id, { importeCents }, k);

  it("el admin emite 4500 sobre un mandato activo con 10000: A=5500 con movimiento tipo domiciliacion", async () => {
    const { admin, a, m } = await mandate();
    const r = await charge(admin, m._id, 4500);
    expect(await saldo(a._id)).toBe(5500);
    expect(r.movimiento).toMatchObject({
      tipo: "domiciliacion",
      importeCents: -4500,
      saldoPosteriorCents: 5500,
    });
    expect(r.movimiento.concepto).toContain("Luz SA");
  });

  it("un usuario no admin no puede emitir cargos", async () => {
    const { ana, a, m } = await mandate();
    expect(await code(charge(ana, m._id, 100))).toBe("FORBIDDEN");
    expect(await saldo(a._id)).toBe(10000);
  });

  it("mandato cancelado: MANDATE_CANCELLED y nada cambia; mandato inexistente: NOT_FOUND", async () => {
    const { ana, admin, a, m } = await mandate();
    await cancelMandate(t.ctx, ana, m._id);
    const before = (await movs(a._id)).length;
    expect(await code(charge(admin, m._id, 100))).toBe("MANDATE_CANCELLED");
    expect(await saldo(a._id)).toBe(10000);
    expect((await movs(a._id)).length).toBe(before);
    expect(await code(charge(admin, "no-existe", 100))).toBe("NOT_FOUND");
  });

  it.each([
    [10000, "OK"],
    [10001, "INSUFFICIENT_FUNDS"],
  ])("cargo de %i con saldo 10000 → %s", async (imp, expected) => {
    const { admin, a, m } = await mandate();
    expect(await code(charge(admin, m._id, imp))).toBe(expected);
    expect(await saldo(a._id)).toBe(expected === "OK" ? 0 : 10000);
  });

  it("idempotencia: misma clave tres veces y 8 a la vez = un cargo; otro importe con la misma clave: conflicto; sin clave o importe inválido: validación", async () => {
    const { admin, a, m } = await mandate();
    const k = key("dup");
    const r = [
      await charge(admin, m._id, 1000, k),
      await charge(admin, m._id, 1000, k),
      await charge(admin, m._id, 1000, k),
    ];
    expect(r.map((x) => x.replayed)).toEqual([false, true, true]);
    await Promise.all(Array.from({ length: 8 }, () => charge(admin, m._id, 300, "paralela")));
    expect(await saldo(a._id)).toBe(10000 - 1000 - 300);
    expect(await code(charge(admin, m._id, 2000, k))).toBe("IDEMPOTENCY_CONFLICT");
    expect(await code(chargeMandate(t.ctx, admin, m._id, { importeCents: 100 }, ""))).toBe(
      "VALIDATION_ERROR",
    );
    for (const importeCents of [0, -5, 1.5, "10"])
      expect(await code(chargeMandate(t.ctx, admin, m._id, { importeCents }, key()))).toBe(
        "VALIDATION_ERROR",
      );
  });

  it("la clave se aísla por mandato: la misma clave sobre otro mandato es otro cargo", async () => {
    const x = await mandate();
    const y = await mandate();
    await charge(x.admin, x.m._id, 100, "misma");
    expect(await code(charge(y.admin, y.m._id, 100, "misma"))).toBe("OK");
    expect(await saldo(y.a._id)).toBe(9900);
  });

  it("repetir un cargo ya aplicado tras cancelar el mandato devuelve el resultado original", async () => {
    const { ana, admin, m, a } = await mandate();
    const k = key("rep");
    await charge(admin, m._id, 500, k);
    await cancelMandate(t.ctx, ana, m._id);
    expect((await charge(admin, m._id, 500, k)).replayed).toBe(true);
    expect(await saldo(a._id)).toBe(9500);
  });

  it("cargo y cancelación simultáneos con el reloj parado: ambas transacciones se serializan (el cargo toca el mandato)", async () => {
    const fixed = () => new Date("2026-12-15T10:00:00.000Z");
    for (let i = 0; i < 25; i++) {
      const { ana, admin, m, a } = await mandate();
      const ctx = { ...t.ctx, now: fixed };
      const [c, x] = await Promise.all([
        code(chargeMandate(ctx, admin, m._id, { importeCents: 100 }, key("race"))),
        code(cancelMandate(ctx, ana, m._id)),
      ]);
      const doc = (await collections(t.db).domiciliacion.findOne({ _id: m._id }))!;
      expect(x).toBe("OK");
      expect(doc.estado).toBe("cancelada");
      if (c === "OK") {
        expect(doc.version).toBe(3); // alta + cargo + cancelación: se serializaron
        expect(await saldo(a._id)).toBe(9900);
      } else {
        expect(c).toBe("MANDATE_CANCELLED");
        expect(doc.version).toBe(2);
        expect(await saldo(a._id)).toBe(10000);
      }
    }
  });
});

describe("tributos y justificante (FR-060–FR-065)", () => {
  it("catálogo: cada tributo tiene emisora y ayuntamiento", async () => {
    await tributo("IBI", "Ayuntamiento de Sevilla");
    const all = await listTributos(t.ctx);
    expect(all.length).toBeGreaterThan(0);
    for (const x of all) {
      expect(x.emisora.trim().length).toBeGreaterThan(0);
      expect(x.ayto.trim().length).toBeGreaterThan(0);
    }
  });

  it("paga 8000 del tributo T con 'REF-123' desde A (10000): A=2000, el pago muestra la cuenta A y hay un PDF en S3", async () => {
    const ana = await person();
    const a = await accountWith(ana, 10000);
    const tr = await tributo();
    const r = await payTributo(
      t.ctx,
      s3,
      ana,
      { tributoId: tr._id, cuentaId: a._id, referencia: "REF-123", importeCents: 8000 },
      key(),
    );
    expect(await saldo(a._id)).toBe(2000);
    expect(r).toMatchObject({ iban: a.iban, replayed: false });
    expect(r.pago).toMatchObject({
      cuenta_id: a._id,
      referencia: "REF-123",
      importeCents: 8000,
      emisora: tr.emisora,
    });
    const mov = (await movs(a._id)).find((m) => m.tipo === "tributo")!;
    expect(mov).toMatchObject({ importeCents: -8000 });
    expect(r.pago.movimiento_id).toBe(mov._id);

    expect(r.pago.justificanteKey).toBe(`justificantes/${r.pago._id}.pdf`);
    const bytes = await s3.get(r.pago.justificanteKey!);
    expect(asText(bytes).startsWith("%PDF-")).toBe(true);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    for (const text of ["REF-123", "80,00", a.iban, tr.emisora])
      expect(hasText(bytes, text)).toBe(true);
    // sin datos personales (REG-002)
    expect(hasText(bytes, emails.get(ana.userId)!)).toBe(false);

    const [listed] = await listPayments(t.ctx, ana);
    expect(listed).toMatchObject({ iban: a.iban });
  });

  it("sin saldo: 10001 con 10000 se rechaza, no queda pago ni justificante", async () => {
    const ana = await person();
    const a = await accountWith(ana, 10000);
    const tr = await tributo();
    expect(
      await code(
        payTributo(
          t.ctx,
          s3,
          ana,
          { tributoId: tr._id, cuentaId: a._id, referencia: "R", importeCents: 10001 },
          key(),
        ),
      ),
    ).toBe("INSUFFICIENT_FUNDS");
    expect(await saldo(a._id)).toBe(10000);
    expect(await collections(t.db).pagoTributo.countDocuments({ cuenta_id: a._id })).toBe(0);
  });

  it("S3 caído: el pago se mantiene sin justificanteKey y el justificante se regenera y se guarda al pedirlo", async () => {
    const ana = await person();
    const a = await accountWith(ana, 10000);
    const tr = await tributo();
    const r = await payTributo(
      t.ctx,
      downStorage,
      ana,
      { tributoId: tr._id, cuentaId: a._id, referencia: "REF-S3", importeCents: 8000 },
      key(),
    );
    expect(await saldo(a._id)).toBe(2000);
    expect(r.pago.justificanteKey).toBeUndefined();
    expect(
      (await collections(t.db).pagoTributo.findOne({ _id: r.pago._id }))!.justificanteKey,
    ).toBeUndefined();

    const caido = await getReceipt(t.ctx, downStorage, ana, r.pago._id); // sigue sin S3: se entrega igualmente
    expect(asText(caido.bytes).startsWith("%PDF-")).toBe(true);
    expect(
      (await collections(t.db).pagoTributo.findOne({ _id: r.pago._id }))!.justificanteKey,
    ).toBeUndefined();

    const ok = await getReceipt(t.ctx, s3, ana, r.pago._id); // vuelve S3: se guarda
    expect(
      (await collections(t.db).pagoTributo.findOne({ _id: r.pago._id }))!.justificanteKey,
    ).toBe(`justificantes/${r.pago._id}.pdf`);
    expect(await s3.get(`justificantes/${r.pago._id}.pdf`)).toEqual(ok.bytes);
    expect(Buffer.from(ok.bytes).equals(Buffer.from(caido.bytes))).toBe(true); // regenerar da el mismo documento
  });

  it("con la clave guardada pero S3 sin responder al leer: se regenera en vez de fallar", async () => {
    const ana = await person();
    const a = await accountWith(ana, 5000);
    const tr = await tributo();
    const r = await payTributo(
      t.ctx,
      s3,
      ana,
      { tributoId: tr._id, cuentaId: a._id, referencia: "R1", importeCents: 1000 },
      key(),
    );
    expect(r.pago.justificanteKey).toBeDefined();
    const got = await getReceipt(t.ctx, downStorage, ana, r.pago._id);
    expect(hasText(got.bytes, "R1")).toBe(true);
  });

  it("justificante ajeno: Bruno y el admin reciben NOT_FOUND; un pago inexistente también", async () => {
    const ana = await person();
    const bruno = await person();
    const admin = await person("admin");
    const a = await accountWith(ana, 5000);
    const tr = await tributo();
    const r = await payTributo(
      t.ctx,
      s3,
      ana,
      { tributoId: tr._id, cuentaId: a._id, referencia: "R", importeCents: 1000 },
      key(),
    );
    expect(await code(getReceipt(t.ctx, s3, ana, r.pago._id))).toBe("OK");
    expect(await code(getReceipt(t.ctx, s3, bruno, r.pago._id))).toBe("NOT_FOUND");
    expect(await code(getReceipt(t.ctx, s3, admin, r.pago._id))).toBe("NOT_FOUND");
    expect(await code(getReceipt(t.ctx, s3, ana, "no-existe"))).toBe("NOT_FOUND");
  });

  it("idempotencia: la misma clave dos veces y 6 a la vez = un solo pago y un solo cargo; otro importe: conflicto", async () => {
    const ana = await person();
    const a = await accountWith(ana, 10000);
    const tr = await tributo();
    const pay = (importeCents: number, k: string, referencia = "R") =>
      payTributo(
        t.ctx,
        s3,
        ana,
        { tributoId: tr._id, cuentaId: a._id, referencia, importeCents },
        k,
      );
    const k = key("dup");
    const r1 = await pay(1000, k);
    const r2 = await pay(1000, k);
    expect([r1.replayed, r2.replayed]).toEqual([false, true]);
    expect(r2.pago._id).toBe(r1.pago._id);
    await Promise.all(Array.from({ length: 6 }, () => pay(500, "paralela")));
    expect(await collections(t.db).pagoTributo.countDocuments({ cuenta_id: a._id })).toBe(2);
    expect(await saldo(a._id)).toBe(10000 - 1000 - 500);
    expect(await code(pay(2000, k))).toBe("IDEMPOTENCY_CONFLICT");
    expect(await code(pay(1000, k, "OTRA"))).toBe("IDEMPOTENCY_CONFLICT");
  });

  it("validaciones: tributo inexistente, cuenta ajena o cerrada, importe y referencia inválidos, sin clave", async () => {
    const ana = await person();
    const bruno = await person();
    const a = await accountWith(ana, 1000);
    const cerrada = await accountWith(ana, 0);
    await closeAccount(t.ctx, ana, cerrada._id);
    const tr = await tributo();
    const pay = (u: SessionUser, body: Record<string, unknown>, k = key()) =>
      payTributo(
        t.ctx,
        s3,
        u,
        { tributoId: tr._id, cuentaId: a._id, referencia: "R", importeCents: 100, ...body },
        k,
      );
    expect(await code(pay(ana, { tributoId: "no-existe" }))).toBe("NOT_FOUND");
    expect(await code(pay(bruno, {}))).toBe("NOT_FOUND");
    expect(await code(pay(ana, { cuentaId: cerrada._id }))).toBe("ACCOUNT_CLOSED");
    for (const bad of [
      { importeCents: 0 },
      { importeCents: -1 },
      { importeCents: 1.5 },
      { referencia: "" },
      { referencia: "   " },
      { referencia: "R".repeat(51) },
    ]) {
      expect(await code(pay(ana, bad))).toBe("VALIDATION_ERROR");
    }
    expect(await code(pay(ana, {}, ""))).toBe("VALIDATION_ERROR");
    expect(await saldo(a._id)).toBe(1000);
    expect(await collections(t.db).pagoTributo.countDocuments({ cuenta_id: a._id })).toBe(0);
  });

  it("una referencia con caracteres que el PDF no admite (emoji) no impide pagar ni generar el justificante", async () => {
    const ana = await person();
    const a = await accountWith(ana, 1000);
    const tr = await tributo();
    const r = await payTributo(
      t.ctx,
      s3,
      ana,
      { tributoId: tr._id, cuentaId: a._id, referencia: "REF-😀-Ł", importeCents: 100 },
      key(),
    );
    expect(r.pago.justificanteKey).toBeDefined();
    expect(hasText(await s3.get(r.pago.justificanteKey!), "REF-?-?")).toBe(true);
  });

  it("al final, todas las cuentas cumplen saldo == Σ movimientos", async () => {
    expect(await verifyLedgerInvariant(t.db)).toEqual([]);
  });
});
