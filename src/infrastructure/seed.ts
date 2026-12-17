import type { Db, MongoClient } from "mongodb";
import { PDFDocument, StandardFonts } from "pdf-lib";
import type { SessionUser } from "@/domain/auth";
import { collections } from "./collections";
import { COLLECTIONS } from "./collections";
import { closeAccount, createUser, listAccounts, openAccount } from "./accounts";
import { cancelMandate, chargeMandate, createMandate } from "./mandates";
import { createCard, listCards, purchase, settleCredit } from "./cards";
import {
  expireDueLoans,
  acceptLoan,
  addLoanDocument,
  approveLoan,
  rejectLoan,
  requestLoan,
} from "./loans";
import { log } from "./observability/logger";
import { postOperation } from "./ledger";
import { transfer } from "./transfers";
import type { ObjectStorage } from "./storage";
import { payTributo, upsertTributo } from "./tributos";
import { withdraw } from "./withdrawals";
import { DomainError } from "@/domain/errors";
import type { LoanType } from "@/domain/prestamos";

export const SEED_ENVS = ["local", "staging", "production"] as const;
export type SeedEnv = (typeof SEED_ENVS)[number];

export type SeedConfig = {
  env: SeedEnv;
  /** `ADMIN_EMAIL`: el admin inicial (FR-007). Nunca va escrito en el código. */
  adminEmail: string;
  /** `DEMO_EMAIL_TEMPLATE` con `{n}`: los usuarios demo reciben de verdad el magic link. */
  demoEmailTemplate: string;
  /** Reloj; por defecto, ahora. El historial se reparte hacia atrás desde aquí. */
  now?: () => Date;
};
type Ctx = { client: MongoClient; db: Db };

const DAY = 24 * 60 * 60_000;

/** Catálogo de tributos municipales (FR-060): emisora y ayuntamiento. */
export const TRIBUTOS = [
  { emisora: "Impuesto sobre Bienes Inmuebles (IBI)", ayto: "Ayuntamiento de Sevilla" },
  { emisora: "Impuesto sobre Vehículos de Tracción Mecánica", ayto: "Ayuntamiento de Madrid" },
  { emisora: "Tasa de recogida de basuras", ayto: "Ayuntamiento de Valencia" },
  { emisora: "Impuesto sobre Actividades Económicas", ayto: "Ayuntamiento de Bilbao" },
] as const;

const DEMO_USERS = [
  { n: 1, nombre: "Ana Demo" },
  { n: 2, nombre: "Bruno Demo" },
  { n: 3, nombre: "Carla Demo" },
  { n: 4, nombre: "Diego Demo" },
] as const;

/** DNI sintéticos con formato válido y claramente falsos (no corresponden a nadie). */
const demoDni = (n: number) => `9000000${n}A`;

export const demoEmail = (template: string, n: number) => template.replaceAll("{n}", String(n));

async function pdfBytes(text: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  page.drawText(text, {
    x: 56,
    y: 780,
    size: 14,
    font: await pdf.embedFont(StandardFonts.Helvetica),
  });
  return pdf.save({ useObjectStreams: false });
}

/**
 * Datos reales de un seed: nunca saldos a mano; todo pasa por los servicios de dominio (FR-092).
 * Es idempotente al repetirlo una ejecución tras otra (claves de idempotencia, referencias únicas y búsquedas por
 * clave natural). No está pensado para dos ejecuciones simultáneas: el workflow manual (OPS-003) lanza una cada vez.
 */
export async function runSeed(ctx: Ctx, storage: ObjectStorage, cfg: SeedConfig) {
  const base = cfg.now ?? (() => new Date());
  const at = (daysAgo: number) => ({
    ...ctx,
    now: () => new Date(base().getTime() - daysAgo * DAY),
  });
  const prefix = `seed:${cfg.env}`;
  const c = collections(ctx.db);

  // Admin inicial (FR-007): una sola vez; sin DNI (opcional para admin).
  let admin = await c.usuario.findOne({ email: cfg.adminEmail.trim().toLowerCase() });
  if (!admin) {
    admin = await createUser(
      at(90),
      { nombre: "Administrador", email: cfg.adminEmail, role: "admin" },
      "seed",
    );
    log("info", "admin creado");
  } else if (admin.role !== "admin") {
    throw new DomainError("VALIDATION_ERROR", "ADMIN_EMAIL pertenece a un usuario que no es admin");
  }
  const adminS: SessionUser = { userId: admin._id, role: "admin" };

  // Catálogo de tributos (FR-060).
  const tributos = [];
  for (const t of TRIBUTOS) tributos.push(await upsertTributo(at(90), t));

  // Usuarios demo (emails desde DEMO_EMAIL_TEMPLATE).
  const users: SessionUser[] = [];
  for (const d of DEMO_USERS) {
    const email = demoEmail(cfg.demoEmailTemplate, d.n).trim().toLowerCase();
    const existing = await c.usuario.findOne({ email });
    const u =
      existing ??
      (await createUser(
        at(80),
        { dni: demoDni(d.n), nombre: d.nombre, email, role: "usuario" },
        "seed",
      ));
    users.push({ userId: u._id, role: "usuario" });
  }
  const [ana, bruno, carla, diego] = users as [SessionUser, SessionUser, SessionUser, SessionUser];

  const ensureAccounts = async (u: SessionUser, n: number) => {
    const have = await listAccounts(ctx, u);
    for (let i = have.length; i < n; i++) await openAccount(at(75 - i), u.userId, "seed");
    return listAccounts(ctx, u);
  };
  const deposit = (
    accountId: string,
    cents: number,
    days: number,
    k: string,
    concepto = "Ingreso de nómina",
  ) =>
    postOperation(at(days), {
      idempotencyKey: `${prefix}:${k}`,
      tipo: "deposito",
      concepto,
      actor: "seed",
      legs: [{ accountId, amountCents: cents }],
    });
  const ensureCard = async (
    u: SessionUser,
    accountId: string,
    tipo: "debito" | "credito",
    limiteCents: number,
  ) => {
    const have = (await listCards(ctx, u)).find(
      (x) => x.tarjeta.tipo === tipo && x.tarjeta.cuenta_id === accountId,
    );
    return have?.tarjeta ?? createCard(at(60), u, { cuentaId: accountId, tipo, limiteCents });
  };
  const ensureMandate = async (u: SessionUser, accountId: string, ref: string, empresa: string) => {
    try {
      return await createMandate(at(50), u, {
        cuentaId: accountId,
        referenciaMandato: ref,
        empresa,
      });
    } catch (e) {
      if (e instanceof DomainError && e.code === "VALIDATION_ERROR")
        return (await c.domiciliacion.findOne({ referenciaMandato: ref }))!;
      throw e;
    }
  };
  const ensureLoan = async (
    u: SessionUser,
    accountId: string,
    spec: {
      tipo: LoanType;
      cantidadCents: number;
      meses: number;
      target: "solicitado" | "aprobado" | "rechazado" | "aceptado" | "expirado";
      daysAgo: number;
    },
  ) => {
    let loan = await c.solicitudPrestamo.findOne({
      usuario_id: u.userId,
      tipo: spec.tipo,
      cantidadCents: spec.cantidadCents,
      meses: spec.meses,
    });
    const when = at(spec.daysAgo);
    loan ??= await requestLoan(when, u, {
      cuentaId: accountId,
      cantidadCents: spec.cantidadCents,
      meses: spec.meses,
      tipo: spec.tipo,
    });
    if (loan.estado === "solicitado" && spec.target !== "solicitado") {
      if (spec.target === "rechazado")
        await rejectLoan(when, adminS, loan._id, { motivo: "Ingresos insuficientes" });
      else await approveLoan(when, adminS, loan._id);
    }
    if (spec.target === "aceptado")
      await acceptLoan(when, u, loan._id, `${prefix}:loan:${loan._id}`).catch((e) => {
        if (!(e instanceof DomainError && e.code === "INVALID_TRANSITION")) throw e; // ya aceptado en una ejecución anterior
      });
    return loan;
  };

  // --- Ana: la cuenta con más historia ---
  const anaAccts = await ensureAccounts(ana, 2);
  const anaCorriente = anaAccts[0]!;
  const anaAhorro = anaAccts[1]!;
  await deposit(anaCorriente._id, 250000, 60, "ana:nomina-1");
  await deposit(anaCorriente._id, 250000, 30, "ana:nomina-2");
  await transfer(
    at(45),
    ana,
    { origenId: anaCorriente._id, ibanDestino: anaAhorro.iban, importeCents: 100000 },
    `${prefix}:ana:ahorro-1`,
  );
  await transfer(
    at(20),
    ana,
    { origenId: anaCorriente._id, ibanDestino: anaAhorro.iban, importeCents: 50000 },
    `${prefix}:ana:ahorro-2`,
  );
  await withdraw(
    at(10),
    ana,
    { cuentaId: anaCorriente._id, importeCents: 20000 },
    `${prefix}:ana:cajero-1`,
  );
  const anaDebito = await ensureCard(ana, anaCorriente._id, "debito", 50000);
  for (const [i, [comercio, cents]] of (
    [
      ["Supermercado", 4520],
      ["Gasolinera", 6000],
      ["Cine", 1800],
      ["Farmacia", 1260],
    ] as const
  ).entries()) {
    await purchase(
      at(25 - i * 5),
      ana,
      anaDebito._id,
      { concepto: comercio, importeCents: cents },
      `${prefix}:ana:debito-${i}`,
    );
  }
  const anaCredito = await ensureCard(ana, anaCorriente._id, "credito", 200000);
  await purchase(
    at(28),
    ana,
    anaCredito._id,
    { concepto: "Electrónica", importeCents: 89900 },
    `${prefix}:ana:credito-0`,
  );
  await purchase(
    at(14),
    ana,
    anaCredito._id,
    { concepto: "Viaje en tren", importeCents: 15400 },
    `${prefix}:ana:credito-1`,
  );
  await settleCredit(at(7), ana, anaCredito._id, `${prefix}:ana:liquidacion-1`).catch((e) => {
    if (!(e instanceof DomainError)) throw e;
  });
  await purchase(
    at(3),
    ana,
    anaCredito._id,
    { concepto: "Restaurante", importeCents: 5600 },
    `${prefix}:ana:credito-2`,
  );
  const anaMandato = await ensureMandate(ana, anaCorriente._id, `SEED-${cfg.env}-ANA-1`, "Luz SA");
  await chargeMandate(
    at(15),
    adminS,
    anaMandato._id,
    { importeCents: 4500 },
    `${prefix}:ana:cargo-luz-1`,
  ).catch((e) => {
    if (!(e instanceof DomainError && e.code === "MANDATE_CANCELLED")) throw e;
  });
  const anaAgua = await ensureMandate(ana, anaCorriente._id, `SEED-${cfg.env}-ANA-2`, "Agua SA");
  if (anaAgua.estado === "activa")
    await cancelMandate(at(12), ana, anaAgua._id).catch(() => undefined); // mandato cancelado de muestra
  await payTributo(
    at(18),
    storage,
    ana,
    {
      tributoId: tributos[0]!._id,
      cuentaId: anaCorriente._id,
      referencia: "IBI-2026-0001",
      importeCents: 38000,
    },
    `${prefix}:ana:tributo-1`,
  );
  const solicitadoLoan = await ensureLoan(ana, anaCorriente._id, {
    tipo: "personal",
    cantidadCents: 500000,
    meses: 24,
    target: "solicitado",
    daysAgo: 2,
  });
  if (!(await c.solicitudPrestamo.findOne({ _id: solicitadoLoan._id }))?.documentos?.length) {
    await addLoanDocument(at(2), storage, ana, solicitadoLoan._id, {
      name: "nomina-ejemplo.pdf",
      contentType: "application/pdf",
      bytes: await pdfBytes("Documento de ejemplo (seed)"),
    });
  }
  await ensureLoan(ana, anaCorriente._id, {
    tipo: "coche",
    cantidadCents: 1000000,
    meses: 48,
    target: "aprobado",
    daysAgo: 1,
  });
  await ensureLoan(ana, anaCorriente._id, {
    tipo: "personal",
    cantidadCents: 300000,
    meses: 12,
    target: "aceptado",
    daysAgo: 40,
  });
  await ensureLoan(ana, anaCorriente._id, {
    tipo: "hipoteca",
    cantidadCents: 15000000,
    meses: 360,
    target: "rechazado",
    daysAgo: 35,
  });
  await ensureLoan(ana, anaCorriente._id, {
    tipo: "coche",
    cantidadCents: 700000,
    meses: 36,
    target: "expirado",
    daysAgo: 12,
  });

  // --- Bruno ---
  const brunoCuenta = (await ensureAccounts(bruno, 1))[0]!;
  await deposit(brunoCuenta._id, 180000, 50, "bruno:nomina-1");
  await withdraw(
    at(25),
    bruno,
    { cuentaId: brunoCuenta._id, importeCents: 30000 },
    `${prefix}:bruno:cajero-1`,
  );
  const brunoDebito = await ensureCard(bruno, brunoCuenta._id, "debito", 30000);
  await purchase(
    at(22),
    bruno,
    brunoDebito._id,
    { concepto: "Librería", importeCents: 2350 },
    `${prefix}:bruno:debito-0`,
  );
  await purchase(
    at(9),
    bruno,
    brunoDebito._id,
    { concepto: "Supermercado", importeCents: 7410 },
    `${prefix}:bruno:debito-1`,
  );
  const brunoMandato = await ensureMandate(
    bruno,
    brunoCuenta._id,
    `SEED-${cfg.env}-BRUNO-1`,
    "Gimnasio Fit",
  );
  await chargeMandate(
    at(8),
    adminS,
    brunoMandato._id,
    { importeCents: 3500 },
    `${prefix}:bruno:cargo-gym-1`,
  ).catch((e) => {
    if (!(e instanceof DomainError && e.code === "MANDATE_CANCELLED")) throw e;
  });
  await ensureLoan(bruno, brunoCuenta._id, {
    tipo: "personal",
    cantidadCents: 200000,
    meses: 18,
    target: "solicitado",
    daysAgo: 3,
  });

  // --- Carla ---
  const carlaCuenta = (await ensureAccounts(carla, 1))[0]!;
  await deposit(carlaCuenta._id, 320000, 55, "carla:nomina-1");
  const carlaCredito = await ensureCard(carla, carlaCuenta._id, "credito", 100000);
  await purchase(
    at(30),
    carla,
    carlaCredito._id,
    { concepto: "Muebles", importeCents: 64000 },
    `${prefix}:carla:credito-0`,
  );
  await purchase(
    at(11),
    carla,
    carlaCredito._id,
    { concepto: "Ropa", importeCents: 36000 },
    `${prefix}:carla:credito-1`,
  ); // al límite
  await payTributo(
    at(16),
    storage,
    carla,
    {
      tributoId: tributos[2]!._id,
      cuentaId: carlaCuenta._id,
      referencia: "BAS-2026-0420",
      importeCents: 9500,
    },
    `${prefix}:carla:tributo-1`,
  );
  await ensureLoan(carla, carlaCuenta._id, {
    tipo: "hipoteca",
    cantidadCents: 9000000,
    meses: 300,
    target: "aprobado",
    daysAgo: 2,
  });

  // --- Diego: cuenta con poco movimiento y una cuenta cerrada ---
  const diegoAccts = await ensureAccounts(diego, 2);
  const diegoCuenta = diegoAccts[0]!;
  const diegoCerrada = diegoAccts[1]!;
  await deposit(diegoCuenta._id, 90000, 40, "diego:nomina-1", "Ingreso inicial");
  await withdraw(
    at(5),
    diego,
    { cuentaId: diegoCuenta._id, importeCents: 12000 },
    `${prefix}:diego:cajero-1`,
  );
  if (diegoCerrada.estado === "abierta")
    await closeAccount(at(30), diego, diegoCerrada._id).catch(() => undefined);

  // Persiste las expiraciones pendientes (el préstamo aprobado hace 12 días).
  await expireDueLoans(ctx);

  const summary = {
    env: cfg.env,
    usuarios: await c.usuario.countDocuments({}),
    cuentas: await c.cuenta.countDocuments({}),
    movimientos: await c.movimiento.countDocuments({}),
    tarjetas: await c.tarjeta.countDocuments({}),
    tarjetaMovimientos: await c.tarjetaMovimiento.countDocuments({}),
    mandatos: await c.domiciliacion.countDocuments({}),
    tributos: await c.tributo.countDocuments({}),
    pagosTributo: await c.pagoTributo.countDocuments({}),
    prestamos: await c.solicitudPrestamo.countDocuments({}),
  };
  log("info", "seed completado", summary);
  return summary;
}

/** FR-093: borra todos los datos. Bloqueado en producción: aborta sin tocar nada. */
export async function resetDatabase(db: Db, appEnv: string): Promise<void> {
  if (appEnv === "production") {
    throw new Error("seed:reset está bloqueado cuando APP_ENV=production: no se ha borrado nada");
  }
  for (const name of COLLECTIONS) await db.collection(name).deleteMany({});
  log("warn", "base de datos vaciada", { appEnv });
}
