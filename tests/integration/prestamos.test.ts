import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SessionUser } from "@/domain/auth";
import { DomainError } from "@/domain/errors";
import { closeAccount, createUser, openAccount } from "@/infrastructure/accounts";
import { collections } from "@/infrastructure/collections";
import { verifyLedgerInvariant } from "@/infrastructure/invariants";
import {
  acceptLoan,
  addLoanDocument,
  approveLoan,
  getLoan,
  getLoanDocument,
  listLoans,
  rejectLoan,
  requestLoan,
} from "@/infrastructure/loans";
import { createS3Storage } from "@/infrastructure/storage";
import { createTestDb, fakeDni, fakeEmail, type TestDb } from "../helpers/db";
import { loadLocalEnv } from "../helpers/envExample";

const env = loadLocalEnv();
const s3 = createS3Storage({
  S3_ENDPOINT: env.S3_ENDPOINT!,
  S3_REGION: env.S3_REGION!,
  S3_ACCESS_KEY_ID: env.S3_ACCESS_KEY_ID!,
  S3_SECRET_ACCESS_KEY: env.S3_SECRET_ACCESS_KEY!,
  S3_BUCKET: env.S3_BUCKET!,
  S3_FORCE_PATH_STYLE: env.S3_FORCE_PATH_STYLE === "true",
});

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
    nombre: "T",
    email: fakeEmail(),
    role,
  });
  return { userId: u._id, role };
}
const saldo = async (id: string) =>
  (await collections(t.db).cuenta.findOne({ _id: id }))!.saldoCents;
const estado = async (id: string) =>
  (await collections(t.db).solicitudPrestamo.findOne({ _id: id }))!.estado;
const movs = (id: string) => collections(t.db).movimiento.find({ cuenta_id: id }).toArray();
const T0 = new Date("2026-12-01T10:00:00.000Z");
const DAY = 24 * 60 * 60_000;

/** Ana con una cuenta y un préstamo en el estado pedido. `clock` mueve el reloj de todas las operaciones. */
async function loanIn(
  state: "solicitado" | "aprobado" | "rechazado" | "aceptado",
  cantidadCents = 100000,
  tipo = "personal",
  meses = 24,
) {
  const ana = await person();
  const admin = await person("admin");
  const cuenta = await openAccount(t.ctx, ana.userId);
  let now = T0;
  const ctx = { ...t.ctx, now: () => now };
  const loan = await requestLoan(ctx, ana, { cuentaId: cuenta._id, cantidadCents, meses, tipo });
  if (state !== "solicitado") {
    if (state === "rechazado")
      await rejectLoan(ctx, admin, loan._id, { motivo: "Ingresos insuficientes" });
    else await approveLoan(ctx, admin, loan._id);
    if (state === "aceptado") await acceptLoan(ctx, ana, loan._id, key("acc"));
  }
  return { ana, admin, cuenta, loan, ctx, setNow: (d: Date) => (now = d) };
}

describe("solicitar (FR-070)", () => {
  it("Ana solicita 100000 a 24 meses tipo personal con destino A: queda solicitado y no mueve dinero", async () => {
    const { loan, cuenta } = await loanIn("solicitado");
    expect(loan).toMatchObject({
      estado: "solicitado",
      cantidadCents: 100000,
      meses: 24,
      tipo: "personal",
      cuenta_id: cuenta._id,
    });
    expect(await saldo(cuenta._id)).toBe(0);
    expect(await movs(cuenta._id)).toHaveLength(0);
  });

  it("cantidad o meses fuera de rango, decimales, tipo inválido, cuenta ajena o cerrada: se rechaza sin crear nada", async () => {
    const ana = await person();
    const bruno = await person();
    const c = await openAccount(t.ctx, ana.userId);
    const mk = (u: SessionUser, b: Record<string, unknown>) =>
      requestLoan(t.ctx, u, {
        cuentaId: c._id,
        cantidadCents: 100000,
        meses: 12,
        tipo: "coche",
        ...b,
      });
    for (const bad of [
      { cantidadCents: 0 },
      { cantidadCents: 100_000_001 },
      { cantidadCents: 10.5 },
      { meses: 0 },
      { meses: 481 },
      { meses: 1.5 },
      { tipo: "yate" },
    ]) {
      expect(await code(mk(ana, bad))).toBe("VALIDATION_ERROR");
    }
    expect(await code(mk(ana, { cantidadCents: 100_000_000, meses: 480 }))).toBe("OK");
    expect(await code(mk(bruno, {}))).toBe("NOT_FOUND");
    const b = await openAccount(t.ctx, bruno.userId);
    await closeAccount(t.ctx, bruno, b._id);
    expect(
      await code(
        requestLoan(t.ctx, bruno, { cuentaId: b._id, cantidadCents: 1, meses: 1, tipo: "coche" }),
      ),
    ).toBe("ACCOUNT_CLOSED");
    expect(
      await collections(t.db).solicitudPrestamo.countDocuments({ usuario_id: bruno.userId }),
    ).toBe(0);
  });

  it("listar: cada usuario ve solo sus solicitudes", async () => {
    const a = await loanIn("solicitado");
    const b = await loanIn("solicitado");
    expect((await listLoans(t.ctx, a.ana)).map((i) => i.loan._id)).toEqual([a.loan._id]);
    expect((await listLoans(t.ctx, b.ana)).map((i) => i.loan._id)).toEqual([b.loan._id]);
    expect(await code(getLoan(t.ctx, b.ana, a.loan._id))).toBe("NOT_FOUND");
  });
});

describe("aprobar y rechazar (FR-071, FR-074, FR-076)", () => {
  it("el admin aprueba una solicitud y rechaza otra con motivo; queda constancia de quién y cuándo", async () => {
    const x = await loanIn("solicitado");
    const approved = await approveLoan(x.ctx, x.admin, x.loan._id);
    expect(approved).toMatchObject({
      estado: "aprobado",
      validadoPor: x.admin.userId,
      fechaAprobacion: T0,
    });
    const y = await loanIn("solicitado");
    const rejected = await rejectLoan(y.ctx, y.admin, y.loan._id, {
      motivo: "Ingresos insuficientes",
    });
    expect(rejected).toMatchObject({
      estado: "rechazado",
      motivoRechazo: "Ingresos insuficientes",
      validadoPor: y.admin.userId,
    });
  });

  it("rechazar sin motivo o con motivo vacío se rechaza y la solicitud sigue solicitada", async () => {
    const x = await loanIn("solicitado");
    for (const body of [undefined, {}, { motivo: "" }, { motivo: "   " }]) {
      expect(await code(rejectLoan(x.ctx, x.admin, x.loan._id, body))).toBe("VALIDATION_ERROR");
    }
    expect(await estado(x.loan._id)).toBe("solicitado");
  });

  it("un usuario (no admin) no aprueba ni rechaza, ni siquiera su propia solicitud: FORBIDDEN y nada cambia", async () => {
    const x = await loanIn("solicitado");
    expect(await code(approveLoan(x.ctx, x.ana, x.loan._id))).toBe("FORBIDDEN");
    expect(await code(rejectLoan(x.ctx, x.ana, x.loan._id, { motivo: "x" }))).toBe("FORBIDDEN");
    expect(await estado(x.loan._id)).toBe("solicitado");
  });

  it("un usuario no admin tampoco valida la solicitud de otro: FORBIDDEN y nada cambia", async () => {
    const x = await loanIn("solicitado");
    const bruno = await person();
    expect(await code(approveLoan(x.ctx, bruno, x.loan._id))).toBe("FORBIDDEN");
    expect(await code(rejectLoan(x.ctx, bruno, x.loan._id, { motivo: "no" }))).toBe("FORBIDDEN");
    expect(await estado(x.loan._id)).toBe("solicitado");
  });

  it("un admin no valida una solicitud propia (BR-06) y una solicitud inexistente es NOT_FOUND", async () => {
    const admin = await person("admin");
    const c = await openAccount(t.ctx, admin.userId);
    const own = await requestLoan(t.ctx, admin, {
      cuentaId: c._id,
      cantidadCents: 1000,
      meses: 12,
      tipo: "coche",
    });
    expect(await code(approveLoan(t.ctx, admin, own._id))).toBe("FORBIDDEN");
    expect(await estado(own._id)).toBe("solicitado");
    expect(await code(approveLoan(t.ctx, admin, "no-existe"))).toBe("NOT_FOUND");
  });

  it.each([
    ["solicitado", "aceptar", "INVALID_TRANSITION"],
    ["rechazado", "aprobar", "INVALID_TRANSITION"],
    ["aceptado", "rechazar", "INVALID_TRANSITION"],
    ["aprobado", "aprobar", "INVALID_TRANSITION"],
    ["aprobado", "rechazar", "INVALID_TRANSITION"],
    ["aceptado", "aprobar", "INVALID_TRANSITION"],
    ["rechazado", "aceptar", "INVALID_TRANSITION"],
  ] as const)(
    "transición inválida: préstamo %s e intento de %s → %s y el estado no cambia",
    async (desde, accion, expected) => {
      const x = await loanIn(desde);
      const before = await estado(x.loan._id);
      const act = {
        aceptar: () => acceptLoan(x.ctx, x.ana, x.loan._id, key("acc")),
        aprobar: () => approveLoan(x.ctx, x.admin, x.loan._id),
        rechazar: () => rejectLoan(x.ctx, x.admin, x.loan._id, { motivo: "no" }),
      }[accion];
      expect(await code(act())).toBe(expected);
      expect(await estado(x.loan._id)).toBe(before);
      expect(await saldo(x.cuenta._id)).toBe(desde === "aceptado" ? 100000 : 0);
    },
  );

  it("aprobar a la vez con dos admin: solo una decisión gana", async () => {
    const x = await loanIn("solicitado");
    const other = await person("admin");
    const r = await Promise.all([
      code(approveLoan(x.ctx, x.admin, x.loan._id)),
      code(rejectLoan(x.ctx, other, x.loan._id, { motivo: "no" })),
    ]);
    expect(r.sort()).toEqual(["INVALID_TRANSITION", "OK"]);
  });
});

describe("aceptar y abonar (FR-072, FR-073, FR-075)", () => {
  it("Ana acepta un préstamo aprobado de 100000: estado aceptado y A sube 100000 en una sola operación tipo prestamo", async () => {
    const x = await loanIn("aprobado");
    const r = await acceptLoan(x.ctx, x.ana, x.loan._id, key("acc"));
    expect(r.loan).toMatchObject({ estado: "aceptado", fechaAceptacion: T0 });
    expect(await saldo(x.cuenta._id)).toBe(100000);
    const m = await movs(x.cuenta._id);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({
      tipo: "prestamo",
      importeCents: 100000,
      operacionId: r.operacionId,
    });
  });

  it("aceptar dos veces: con la misma clave devuelve lo mismo; con otra clave es una transición inválida; A sube una sola vez", async () => {
    const x = await loanIn("aprobado");
    const k = key("acc");
    const r1 = await acceptLoan(x.ctx, x.ana, x.loan._id, k);
    const r2 = await acceptLoan(x.ctx, x.ana, x.loan._id, k);
    expect(r2).toMatchObject({ operacionId: r1.operacionId, replayed: true });
    expect(await code(acceptLoan(x.ctx, x.ana, x.loan._id, key("otra")))).toBe(
      "INVALID_TRANSITION",
    );
    expect(await saldo(x.cuenta._id)).toBe(100000);
    expect(await movs(x.cuenta._id)).toHaveLength(1);
  });

  it("8 aceptaciones simultáneas con claves distintas y 8 con la misma: se abona una sola vez", async () => {
    const x = await loanIn("aprobado");
    const r = await Promise.all(
      Array.from({ length: 8 }, () => code(acceptLoan(x.ctx, x.ana, x.loan._id, key("par")))),
    );
    expect(r.filter((v) => v === "OK")).toHaveLength(1);
    expect(r.filter((v) => v === "INVALID_TRANSITION")).toHaveLength(7);
    expect(await saldo(x.cuenta._id)).toBe(100000);
    const y = await loanIn("aprobado");
    const same = key("misma");
    await Promise.all(Array.from({ length: 8 }, () => acceptLoan(y.ctx, y.ana, y.loan._id, same)));
    expect(await saldo(y.cuenta._id)).toBe(100000);
    expect(await movs(y.cuenta._id)).toHaveLength(1);
  });

  it("sin clave, de otro usuario o sin que esté aprobado: se rechaza sin abonar", async () => {
    const x = await loanIn("aprobado");
    expect(await code(acceptLoan(x.ctx, x.ana, x.loan._id, ""))).toBe("VALIDATION_ERROR");
    expect(await code(acceptLoan(x.ctx, await person(), x.loan._id, key()))).toBe("NOT_FOUND");
    expect(await saldo(x.cuenta._id)).toBe(0);
    expect(await estado(x.loan._id)).toBe("aprobado");
  });

  it("si la cuenta destino se cerró, no se acepta ni se abona y el préstamo sigue aprobado (atomicidad)", async () => {
    const x = await loanIn("aprobado");
    await closeAccount(t.ctx, x.ana, x.cuenta._id);
    expect(await code(acceptLoan(x.ctx, x.ana, x.loan._id, key("acc")))).toBe("ACCOUNT_CLOSED");
    expect(await estado(x.loan._id)).toBe("aprobado");
    expect(await movs(x.cuenta._id)).toHaveLength(0);
  });
});

describe("expiración (FR-077, BR-10)", () => {
  it.each([
    ["6 días 23 h 59 min", 7 * DAY - 60_000, "OK", "aceptado"],
    ["7 días", 7 * DAY, "INVALID_TRANSITION", "expirado"],
    ["8 días", 8 * DAY, "INVALID_TRANSITION", "expirado"],
  ])(
    "aprobado hace %s, al aceptar → %s y el estado queda %s",
    async (_n, ms, expected, finalState) => {
      const x = await loanIn("aprobado");
      x.setNow(new Date(T0.getTime() + ms));
      expect(await code(acceptLoan(x.ctx, x.ana, x.loan._id, key("acc")))).toBe(expected);
      expect(await estado(x.loan._id)).toBe(finalState);
      expect(await saldo(x.cuenta._id)).toBe(expected === "OK" ? 100000 : 0);
    },
  );

  it("al consultar (lista o detalle) un aprobado de 7 días pasa a expirado, con su fecha; uno de 6 días no", async () => {
    const x = await loanIn("aprobado");
    const y = await loanIn("aprobado");
    x.setNow(new Date(T0.getTime() + 7 * DAY));
    expect((await listLoans(x.ctx, x.ana))[0]!.loan).toMatchObject({
      estado: "expirado",
      fechaExpiracion: new Date(T0.getTime() + 7 * DAY),
    });
    y.setNow(new Date(T0.getTime() + 7 * DAY - 1));
    expect((await getLoan(y.ctx, y.ana, y.loan._id)).loan.estado).toBe("aprobado");
    y.setNow(new Date(T0.getTime() + 7 * DAY));
    expect((await getLoan(y.ctx, y.ana, y.loan._id)).loan.estado).toBe("expirado");
  });

  it("un expirado no se puede aceptar, aprobar ni rechazar; los solicitados y rechazados no expiran", async () => {
    const x = await loanIn("aprobado");
    const s = await loanIn("solicitado");
    const r = await loanIn("rechazado");
    x.setNow(new Date(T0.getTime() + 30 * DAY));
    await getLoan(x.ctx, x.ana, x.loan._id);
    expect(await code(acceptLoan(x.ctx, x.ana, x.loan._id, key()))).toBe("INVALID_TRANSITION");
    expect(await code(approveLoan(x.ctx, x.admin, x.loan._id))).toBe("INVALID_TRANSITION");
    s.setNow(new Date(T0.getTime() + 30 * DAY));
    r.setNow(new Date(T0.getTime() + 30 * DAY));
    expect((await getLoan(s.ctx, s.ana, s.loan._id)).loan.estado).toBe("solicitado");
    expect((await getLoan(r.ctx, r.ana, r.loan._id)).loan.estado).toBe("rechazado");
  });

  it("aceptar el día 7 menos 1 ms en carrera con la expiración: nunca queda aceptado y expirado a la vez", async () => {
    for (let i = 0; i < 10; i++) {
      const x = await loanIn("aprobado");
      x.setNow(new Date(T0.getTime() + 7 * DAY - 1));
      const [a] = await Promise.all([
        code(acceptLoan(x.ctx, x.ana, x.loan._id, key())),
        getLoan(x.ctx, x.ana, x.loan._id),
      ]);
      expect(a).toBe("OK");
      expect(await estado(x.loan._id)).toBe("aceptado");
      expect(await saldo(x.cuenta._id)).toBe(100000);
    }
  });
});

describe("TIN y cuadro (FR-078)", () => {
  it.each([
    ["personal", 8],
    ["coche", 6],
    ["hipoteca", 3],
  ])("la solicitud de tipo %s muestra TIN %i %%", async (tipo, tin) => {
    const x = await loanIn("solicitado", 100000, tipo, 12);
    expect((await getLoan(t.ctx, x.ana, x.loan._id)).tinPercent).toBe(tin);
  });

  it("100000 a 12 meses personal: cuota 8699 (meses 1–11), 8697 el 12, total 104386, saldo final 0 y ningún movimiento", async () => {
    const x = await loanIn("solicitado", 100000, "personal", 12);
    const d = await getLoan(t.ctx, x.ana, x.loan._id);
    expect(d.rows.slice(0, 11).every((r) => r.cuotaCents === 8699)).toBe(true);
    expect(d.rows[11]!.cuotaCents).toBe(8697);
    expect(d.totalCents).toBe(104386);
    expect(d.rows[11]!.saldoCents).toBe(0);
    expect(await movs(x.cuenta._id)).toHaveLength(0);
    expect(await saldo(x.cuenta._id)).toBe(0);
  });
});

describe("documentos adjuntos (FR-079)", () => {
  const pdf = (n = 0) => ({
    name: `nomina-${n}.pdf`,
    contentType: "application/pdf",
    bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, n]),
  });

  it("Ana adjunta un PDF: queda en S3 con clave propia, referenciado por la solicitud; el solicitante y el admin lo descargan", async () => {
    const x = await loanIn("solicitado");
    const doc = await addLoanDocument(t.ctx, s3, x.ana, x.loan._id, pdf(7));
    expect(doc).toMatchObject({
      nombre: "nomina-7.pdf",
      contentType: "application/pdf",
      sizeBytes: 7,
    });
    expect(doc.key).toBe(`prestamos/${x.loan._id}/${doc.id}`);
    expect(
      (await collections(t.db).solicitudPrestamo.findOne({ _id: x.loan._id }))!.documentos,
    ).toEqual([doc]);
    expect(await s3.get(doc.key)).toEqual(pdf(7).bytes);
    expect((await getLoanDocument(t.ctx, s3, x.ana, x.loan._id, doc.id)).bytes).toEqual(
      pdf(7).bytes,
    );
    expect((await getLoanDocument(t.ctx, s3, x.admin, x.loan._id, doc.id)).bytes).toEqual(
      pdf(7).bytes,
    );
  });

  it("un usuario ajeno recibe NOT_FOUND; un documento inexistente también", async () => {
    const x = await loanIn("solicitado");
    const doc = await addLoanDocument(t.ctx, s3, x.ana, x.loan._id, pdf());
    expect(await code(getLoanDocument(t.ctx, s3, await person(), x.loan._id, doc.id))).toBe(
      "NOT_FOUND",
    );
    expect(await code(getLoanDocument(t.ctx, s3, x.ana, x.loan._id, "no-existe"))).toBe(
      "NOT_FOUND",
    );
    expect(await code(addLoanDocument(t.ctx, s3, await person(), x.loan._id, pdf()))).toBe(
      "NOT_FOUND",
    );
  });

  it("tipo no permitido, contenido que no coincide, vacío y más de 4 MB: VALIDATION_ERROR sin guardar nada", async () => {
    const x = await loanIn("solicitado");
    const add = (f: { name: string; contentType: string; bytes: Uint8Array }) =>
      addLoanDocument(t.ctx, s3, x.ana, x.loan._id, f);
    expect(
      await code(add({ name: "a.txt", contentType: "text/plain", bytes: new Uint8Array([1, 2]) })),
    ).toBe("VALIDATION_ERROR");
    expect(await code(add({ name: "a.png", contentType: "image/png", bytes: pdf().bytes }))).toBe(
      "VALIDATION_ERROR",
    );
    expect(
      await code(add({ name: "a.pdf", contentType: "application/pdf", bytes: new Uint8Array() })),
    ).toBe("VALIDATION_ERROR");
    const big = new Uint8Array(4 * 1024 * 1024 + 1);
    big.set(pdf().bytes);
    expect(await code(add({ name: "a.pdf", contentType: "application/pdf", bytes: big }))).toBe(
      "VALIDATION_ERROR",
    );
    expect(
      (await collections(t.db).solicitudPrestamo.findOne({ _id: x.loan._id }))!.documentos ?? [],
    ).toHaveLength(0);
  });

  it("el nombre se sanea: '../../etc/passwd' se guarda como 'passwd' y la clave no depende del nombre", async () => {
    const x = await loanIn("solicitado");
    const doc = await addLoanDocument(t.ctx, s3, x.ana, x.loan._id, {
      ...pdf(),
      name: "../../etc/passwd",
    });
    expect(doc.nombre).toBe("passwd");
    expect(doc.key).not.toContain("passwd");
  });

  it("máximo 5: el sexto se rechaza; 8 subidas simultáneas dejan exactamente 5 y el resto de objetos se borra", async () => {
    const x = await loanIn("solicitado");
    const r = await Promise.all(
      Array.from({ length: 8 }, (_, n) =>
        code(addLoanDocument(t.ctx, s3, x.ana, x.loan._id, pdf(n))),
      ),
    );
    expect(r.filter((v) => v === "OK")).toHaveLength(5);
    expect(r.filter((v) => v === "VALIDATION_ERROR")).toHaveLength(3);
    const docs = (await collections(t.db).solicitudPrestamo.findOne({ _id: x.loan._id }))!
      .documentos!;
    expect(docs).toHaveLength(5);
    for (const d of docs) expect((await s3.get(d.key)).byteLength).toBe(7);
    expect(await code(addLoanDocument(t.ctx, s3, x.ana, x.loan._id, pdf(9)))).toBe(
      "VALIDATION_ERROR",
    );
  });

  it("solo en estado solicitado: tras aprobar, rechazar o aceptar ya no se adjunta", async () => {
    for (const st of ["aprobado", "rechazado", "aceptado"] as const) {
      const x = await loanIn(st);
      expect(await code(addLoanDocument(t.ctx, s3, x.ana, x.loan._id, pdf()))).toBe(
        "INVALID_TRANSITION",
      );
    }
  });
});

describe("integridad", () => {
  it("al final, todas las cuentas cumplen saldo == Σ movimientos", async () => {
    expect(await verifyLedgerInvariant(t.db)).toEqual([]);
  });
});
