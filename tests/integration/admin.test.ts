import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SessionUser } from "@/domain/auth";
import { DomainError } from "@/domain/errors";
import {
  closeAccount,
  createUser,
  getAccountDetail,
  listAccounts,
  openAccount,
} from "@/infrastructure/accounts";
import {
  listActiveMandates,
  listAllAccounts,
  listLoansByState,
  listUsers,
} from "@/infrastructure/admin";
import { sessionUserFromCookie } from "@/infrastructure/auth";
import { cancelCard, createCard, listCards, purchase, settleCredit } from "@/infrastructure/cards";
import { collections } from "@/infrastructure/collections";
import { startDeposit } from "@/infrastructure/deposits";
import { usuarioAdminDto } from "@/infrastructure/dto";
import { endImpersonation, startImpersonation } from "@/infrastructure/impersonation";
import {
  acceptLoan,
  addLoanDocument,
  approveLoan,
  listLoans,
  rejectLoan,
  requestLoan,
} from "@/infrastructure/loans";
import { postOperation } from "@/infrastructure/ledger";
import {
  cancelMandate,
  chargeMandate,
  createMandate,
  listMandates,
} from "@/infrastructure/mandates";
import { signSession } from "@/infrastructure/session";
import { transfer } from "@/infrastructure/transfers";
import { payTributo } from "@/infrastructure/tributos";
import { withdraw } from "@/infrastructure/withdrawals";
import { auditCreate } from "@/domain/audit";
import { newId } from "@/domain/ids";
import { createTestDb, fakeDni, fakeEmail, type TestDb } from "../helpers/db";
import { fakeGateway } from "../helpers/stripe";

const SECRET = "a".repeat(32);
const T0 = new Date("2026-12-15T10:00:00.000Z");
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
async function person(role: "usuario" | "admin" = "usuario"): Promise<SessionUser> {
  const u = await createUser(t.ctx, {
    ...(role === "usuario" ? { dni: fakeDni() } : {}),
    nombre: `N-${key("n")}`,
    email: fakeEmail(),
    role,
  });
  return { userId: u._id, role };
}
const audits = (adminId?: string) =>
  collections(t.db)
    .auditoriaImpersonacion.find(adminId ? { admin_id: adminId } : {})
    .toArray();

describe("iniciar y terminar la impersonación (FR-081, FR-084, FR-085, FR-086)", () => {
  it("el admin impersona a Ana: se registra el inicio, sin fin, con admin y usuario", async () => {
    const admin = await person("admin");
    const ana = await person();
    const a = await startImpersonation({ db: t.db, now: () => T0 }, admin, ana.userId);
    expect(a).toMatchObject({
      admin_id: admin.userId,
      usuario_id: ana.userId,
      inicio: T0,
      acciones: [],
    });
    expect(a.fin).toBeUndefined();
    expect(await audits(admin.userId)).toHaveLength(1);
  });

  it("un usuario normal no impersona: FORBIDDEN y no queda ningún registro", async () => {
    const bruno = await person();
    const ana = await person();
    expect(await code(startImpersonation(t.ctx, bruno, ana.userId))).toBe("FORBIDDEN");
    expect(await audits(bruno.userId)).toHaveLength(0);
  });

  it("no se impersona a otro admin ni a un usuario inexistente, y no se encadenan impersonaciones", async () => {
    const admin = await person("admin");
    const otherAdmin = await person("admin");
    const ana = await person();
    expect(await code(startImpersonation(t.ctx, admin, otherAdmin.userId))).toBe(
      "VALIDATION_ERROR",
    );
    expect(await code(startImpersonation(t.ctx, admin, "no-existe"))).toBe("NOT_FOUND");
    expect(
      await code(
        startImpersonation(
          t.ctx,
          {
            userId: ana.userId,
            role: "usuario",
            impersonatedBy: admin.userId,
            impersonationId: "x",
          },
          ana.userId,
        ),
      ),
    ).toBe("FORBIDDEN");
    expect(await audits(admin.userId)).toHaveLength(0);
  });

  it("salir registra el fin; salir dos veces o sin impersonación es una transición inválida", async () => {
    const admin = await person("admin");
    const ana = await person();
    let now = T0;
    const ctx = { db: t.db, now: () => now };
    const a = await startImpersonation(ctx, admin, ana.userId);
    const imp: SessionUser = {
      userId: ana.userId,
      role: "usuario",
      impersonatedBy: admin.userId,
      impersonationId: a._id,
    };
    now = new Date(T0.getTime() + 90_000);
    expect((await endImpersonation(ctx, imp)).fin).toEqual(now);
    expect(await code(endImpersonation(ctx, imp))).toBe("INVALID_TRANSITION");
    expect(await code(endImpersonation(ctx, ana))).toBe("INVALID_TRANSITION");
  });

  it("empezar otra cierra el registro que hubiera quedado abierto: como mucho una activa por admin", async () => {
    const admin = await person("admin");
    const ana = await person();
    const bruno = await person();
    const first = await startImpersonation({ db: t.db, now: () => T0 }, admin, ana.userId);
    const second = await startImpersonation(
      { db: t.db, now: () => new Date(T0.getTime() + 1000) },
      admin,
      bruno.userId,
    );
    const all = await audits(admin.userId);
    expect(all.filter((x) => !x.fin).map((x) => x._id)).toEqual([second._id]);
    expect(all.find((x) => x._id === first._id)!.fin).toEqual(new Date(T0.getTime() + 1000));
  });
});

describe("la sesión con impersonación (ADR-003, FR-082)", () => {
  async function impersonating() {
    const admin = await person("admin");
    const ana = await person();
    const a = await startImpersonation(t.ctx, admin, ana.userId);
    return { admin, ana, a, cookie: signSession(admin.userId, new Date(), SECRET, a._id) };
  }
  const ctx = () => ({ db: t.db, secret: SECRET });

  it("la cookie con imp resuelve al usuario impersonado, marcado con el admin real y el registro", async () => {
    const { admin, ana, a, cookie } = await impersonating();
    expect(await sessionUserFromCookie(ctx(), cookie)).toEqual({
      userId: ana.userId,
      role: "usuario",
      impersonatedBy: admin.userId,
      impersonationId: a._id,
    });
  });

  it("al salir (aunque sea desde otra pestaña) la cookie con imp deja de impersonar: vuelve a ser el admin", async () => {
    const { admin, ana, a, cookie } = await impersonating();
    await endImpersonation(t.ctx, {
      userId: ana.userId,
      role: "usuario",
      impersonatedBy: admin.userId,
      impersonationId: a._id,
    });
    expect(await sessionUserFromCookie(ctx(), cookie)).toEqual({
      userId: admin.userId,
      role: "admin",
    });
  });

  it("un imp de otro admin, inexistente o en la cookie de un usuario normal no da ningún poder", async () => {
    const x = await impersonating();
    const other = await person("admin");
    const otherCookie = signSession(other.userId, new Date(), SECRET, x.a._id); // el registro es de x.admin
    expect(await sessionUserFromCookie(ctx(), otherCookie)).toEqual({
      userId: other.userId,
      role: "admin",
    });
    expect(
      await sessionUserFromCookie(
        ctx(),
        signSession(other.userId, new Date(), SECRET, "no-existe"),
      ),
    ).toEqual({ userId: other.userId, role: "admin" });
    const bruno = await person();
    expect(
      await sessionUserFromCookie(ctx(), signSession(bruno.userId, new Date(), SECRET, x.a._id)),
    ).toEqual({ userId: bruno.userId, role: "usuario" });
  });

  it("impersonar no alarga la sesión: caduca a los 7 días desde el login", async () => {
    const admin = await person("admin");
    const ana = await person();
    const a = await startImpersonation(t.ctx, admin, ana.userId);
    const cookie = signSession(admin.userId, T0, SECRET, a._id);
    const at = (ms: number) => ({ ...ctx(), now: () => new Date(T0.getTime() + ms) });
    const DAY = 24 * 60 * 60_000;
    expect((await sessionUserFromCookie(at(7 * DAY - 1000), cookie))?.impersonatedBy).toBe(
      admin.userId,
    );
    expect(await sessionUserFromCookie(at(7 * DAY), cookie)).toBeNull();
  });
});

describe("solo lectura durante la impersonación (FR-083, BR-07)", () => {
  /** Ana con cuenta con saldo, tarjeta de crédito con deuda, mandato, préstamo solicitado y otro aprobado. */
  async function world() {
    const admin = await person("admin");
    const ana = await person();
    const cuenta = await openAccount(t.ctx, ana.userId);
    await postOperation(t.ctx, {
      idempotencyKey: key("f"),
      tipo: "deposito",
      concepto: "d",
      actor: "s",
      legs: [{ accountId: cuenta._id, amountCents: 50000 }],
    });
    const card = await createCard(t.ctx, ana, {
      cuentaId: cuenta._id,
      tipo: "credito",
      limiteCents: 20000,
    });
    await purchase(t.ctx, ana, card._id, { concepto: "x", importeCents: 1000 }, key());
    const mandato = await createMandate(t.ctx, ana, {
      cuentaId: cuenta._id,
      referenciaMandato: key("MND"),
      empresa: "Luz SA",
    });
    const pending = await requestLoan(t.ctx, ana, {
      cuentaId: cuenta._id,
      cantidadCents: 10000,
      meses: 12,
      tipo: "coche",
    });
    const approvedLoan = await requestLoan(t.ctx, ana, {
      cuentaId: cuenta._id,
      cantidadCents: 10000,
      meses: 12,
      tipo: "coche",
    });
    await approveLoan(t.ctx, admin, approvedLoan._id);
    const tributo = {
      _id: newId(),
      ...auditCreate("seed", new Date()),
      emisora: "IBI",
      ayto: "Sevilla",
    };
    await collections(t.db).tributo.insertOne(tributo);
    const a = await startImpersonation(t.ctx, admin, ana.userId);
    const imp: SessionUser = {
      userId: ana.userId,
      role: "usuario",
      impersonatedBy: admin.userId,
      impersonationId: a._id,
    };
    const impAdmin: SessionUser = {
      userId: admin.userId,
      role: "admin",
      impersonatedBy: admin.userId,
      impersonationId: a._id,
    };
    return { admin, ana, cuenta, card, mandato, pending, approvedLoan, tributo, imp, impAdmin };
  }
  const snapshot = async () => {
    const out: Record<string, unknown> = {};
    for (const name of [
      "cuenta",
      "movimiento",
      "tarjeta",
      "tarjetaMovimiento",
      "domiciliacion",
      "pagoTributo",
      "solicitudPrestamo",
      "depositoStripe",
    ] as const) {
      out[name] = await t.db.collection(name).find({}).sort({ _id: 1 }).toArray();
    }
    return out;
  };

  it("todas las operaciones de escritura se rechazan con IMPERSONATION_READ_ONLY y no cambia ni un dato", async () => {
    const w = await world();
    const before = await snapshot();
    const pdf = {
      name: "a.pdf",
      contentType: "application/pdf",
      bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
    };
    const noStorage = {
      put: () => Promise.reject(new Error("no debe llamarse")),
      get: () => Promise.reject(new Error("no")),
      remove: () => Promise.reject(new Error("no")),
    };
    const attempts: Record<string, () => Promise<unknown>> = {
      transferir: () =>
        transfer(
          t.ctx,
          w.imp,
          { origenId: w.cuenta._id, ibanDestino: "ES0000000000000000000000", importeCents: 100 },
          key(),
        ),
      retirar: () => withdraw(t.ctx, w.imp, { cuentaId: w.cuenta._id, importeCents: 100 }, key()),
      depositar: () =>
        startDeposit(
          t.ctx,
          fakeGateway(),
          w.imp,
          { cuentaId: w.cuenta._id, importeCents: 500 },
          "http://x",
        ),
      cerrarCuenta: () => closeAccount(t.ctx, w.imp, w.cuenta._id),
      crearTarjeta: () =>
        createCard(t.ctx, w.imp, { cuentaId: w.cuenta._id, tipo: "debito", limiteCents: 100 }),
      comprar: () =>
        purchase(t.ctx, w.imp, w.card._id, { concepto: "x", importeCents: 100 }, key()),
      liquidar: () => settleCredit(t.ctx, w.imp, w.card._id, key()),
      cancelarTarjeta: () => cancelCard(t.ctx, w.imp, w.card._id),
      crearMandato: () =>
        createMandate(t.ctx, w.imp, {
          cuentaId: w.cuenta._id,
          referenciaMandato: key("R"),
          empresa: "X",
        }),
      cancelarMandato: () => cancelMandate(t.ctx, w.imp, w.mandato._id),
      cargoMandato: () =>
        chargeMandate(t.ctx, w.impAdmin, w.mandato._id, { importeCents: 100 }, key()),
      pagarTributo: () =>
        payTributo(
          t.ctx,
          noStorage,
          w.imp,
          { tributoId: w.tributo._id, cuentaId: w.cuenta._id, referencia: "R", importeCents: 100 },
          key(),
        ),
      solicitarPrestamo: () =>
        requestLoan(t.ctx, w.imp, {
          cuentaId: w.cuenta._id,
          cantidadCents: 100,
          meses: 1,
          tipo: "coche",
        }),
      aceptarPrestamo: () => acceptLoan(t.ctx, w.imp, w.approvedLoan._id, key()),
      adjuntar: () => addLoanDocument(t.ctx, noStorage, w.imp, w.pending._id, pdf),
      aprobarPrestamo: () => approveLoan(t.ctx, w.impAdmin, w.pending._id),
      rechazarPrestamo: () => rejectLoan(t.ctx, w.impAdmin, w.pending._id, { motivo: "no" }),
    };
    for (const [name, attempt] of Object.entries(attempts)) {
      expect(await code(attempt()), name).toBe("IMPERSONATION_READ_ONLY");
    }
    expect(await snapshot()).toEqual(before);
  });

  it("la lectura sí funciona como el usuario impersonado: cuentas, detalle, tarjetas, mandatos y préstamos", async () => {
    const w = await world();
    expect((await listAccounts(t.ctx, w.imp)).map((c) => c._id)).toEqual([w.cuenta._id]);
    expect((await getAccountDetail(t.ctx, w.imp, w.cuenta._id)).cuenta.saldoCents).toBe(50000);
    expect((await listCards(t.ctx, w.imp))[0]!.consumoCents).toBe(1000);
    expect(await listMandates(t.ctx, w.imp)).toHaveLength(1);
    expect((await listLoans(t.ctx, w.imp)).length).toBe(2);
  });
});

describe("listados del admin (FR-080)", () => {
  async function seed() {
    const admin = await person("admin");
    const ana = await person();
    const bruno = await person();
    const a1 = await openAccount(t.ctx, ana.userId);
    await openAccount(t.ctx, ana.userId);
    const b1 = await openAccount(t.ctx, bruno.userId);
    const loanA = await requestLoan(t.ctx, ana, {
      cuentaId: a1._id,
      cantidadCents: 10000,
      meses: 12,
      tipo: "coche",
    });
    const loanB = await requestLoan(t.ctx, bruno, {
      cuentaId: b1._id,
      cantidadCents: 20000,
      meses: 24,
      tipo: "personal",
    });
    await approveLoan(t.ctx, admin, loanB._id);
    const m = await createMandate(t.ctx, ana, {
      cuentaId: a1._id,
      referenciaMandato: key("MND"),
      empresa: "Luz SA",
    });
    const m2 = await createMandate(t.ctx, ana, {
      cuentaId: a1._id,
      referenciaMandato: key("MND"),
      empresa: "Agua SA",
    });
    await cancelMandate(t.ctx, ana, m2._id);
    return { admin, ana, bruno, a1, b1, loanA, loanB, m };
  }
  const all = { page: 1, size: 100 };

  it("ve todos los usuarios con su número de cuentas, sin DNI", async () => {
    const s = await seed();
    const r = await listUsers(t.ctx, s.admin, all);
    const ana = r.items.find((i) => i.usuario._id === s.ana.userId)!;
    expect(ana.cuentas).toBe(2);
    expect(r.items.find((i) => i.usuario._id === s.bruno.userId)!.cuentas).toBe(1);
    expect(r.items.find((i) => i.usuario._id === s.admin.userId)!.cuentas).toBe(0);
    const dto = JSON.stringify(usuarioAdminDto(ana.usuario, ana.cuentas));
    expect(dto).not.toContain(ana.usuario.dni!);
    expect(dto).toContain(ana.usuario.email);
  });

  it("ve todas las cuentas con su titular", async () => {
    const s = await seed();
    const r = await listAllAccounts(t.ctx, s.admin, all);
    expect(r.items.find((i) => i.cuenta._id === s.a1._id)!.titular).toBeTruthy();
    expect(r.total).toBeGreaterThanOrEqual(3);
  });

  it("préstamos: por defecto solo los solicitados; con ?estado se filtra; estado inválido es VALIDATION_ERROR", async () => {
    const s = await seed();
    const pending = (await listLoansByState(t.ctx, s.admin, undefined, all)).items.map(
      (i) => i.loan._id,
    );
    expect(pending).toContain(s.loanA._id);
    expect(pending).not.toContain(s.loanB._id);
    expect(
      (await listLoansByState(t.ctx, s.admin, "aprobado", all)).items.map((i) => i.loan._id),
    ).toContain(s.loanB._id);
    expect(await code(listLoansByState(t.ctx, s.admin, "inventado", all))).toBe("VALIDATION_ERROR");
  });

  it("mandatos: solo los activos", async () => {
    const s = await seed();
    const r = await listActiveMandates(t.ctx, s.admin, all);
    expect(r.items.some((i) => i.mandato._id === s.m._id)).toBe(true);
    expect(r.items.every((i) => i.mandato.estado === "activa")).toBe(true);
  });

  it("paginación: tamaño por defecto 10 y límites de page/size", async () => {
    const s = await seed();
    const r = await listUsers(t.ctx, s.admin, {});
    expect(r.size).toBe(10);
    expect(await code(listUsers(t.ctx, s.admin, { size: 101 }))).toBe("VALIDATION_ERROR");
    expect(await code(listUsers(t.ctx, s.admin, { page: 0 }))).toBe("VALIDATION_ERROR");
  });

  it("un usuario normal, y un admin impersonando, no listan nada: FORBIDDEN", async () => {
    const s = await seed();
    const imp: SessionUser = {
      userId: s.ana.userId,
      role: "usuario",
      impersonatedBy: s.admin.userId,
      impersonationId: "x",
    };
    for (const who of [s.ana, imp]) {
      expect(await code(listUsers(t.ctx, who, all))).toBe("FORBIDDEN");
      expect(await code(listAllAccounts(t.ctx, who, all))).toBe("FORBIDDEN");
      expect(await code(listLoansByState(t.ctx, who, undefined, all))).toBe("FORBIDDEN");
      expect(await code(listActiveMandates(t.ctx, who, all))).toBe("FORBIDDEN");
    }
  });

  it("los préstamos aprobados hace 7 días aparecen ya como expirados al listar", async () => {
    const s = await seed();
    const later = {
      client: t.client,
      db: t.db,
      now: () => new Date(Date.now() + 8 * 24 * 60 * 60_000),
    };
    expect(
      (await listLoansByState(later, s.admin, "expirado", all)).items.map((i) => i.loan._id),
    ).toContain(s.loanB._id);
  });
});
