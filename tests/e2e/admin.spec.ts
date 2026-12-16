import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createUser, openAccount } from "../../src/infrastructure/accounts";
import { requestLoan } from "../../src/infrastructure/loans";
import { postOperation } from "../../src/infrastructure/ledger";
import { createMandate } from "../../src/infrastructure/mandates";
import { ensureSchema } from "../../src/infrastructure/schema";
import { E2E_DB, E2E_URL } from "../helpers/e2e";
import { loadLocalEnv } from "../helpers/envExample";

const env = loadLocalEnv();
const run = randomUUID().slice(0, 8);
const emails = {
  ana: `ad.ana.${run}@example.com`,
  bruno: `ad.bruno.${run}@example.com`,
  admin: `ad.admin.${run}@example.com`,
};
const nombres = { ana: `Ana ${run}`, bruno: `Bruno ${run}`, admin: `Admin ${run}` };
let client: MongoClient;
const ids: Record<string, string> = {};
let anaCuenta = { id: "", iban: "" };
let loanId = "";
const MANDATE_REF = `MND-${run}`;

test.beforeAll(async () => {
  client = await new MongoClient(env.MONGODB_URI!, { serverSelectionTimeoutMS: 3000 }).connect();
  const db = client.db(E2E_DB);
  await ensureSchema(db);
  let n = 90000000 + Math.floor(Math.random() * 900000);
  for (const k of ["ana", "bruno", "admin"] as const) {
    const admin = k === "admin";
    const u = await createUser(
      { db },
      {
        ...(admin ? {} : { dni: `${n++}A` }),
        nombre: nombres[k],
        email: emails[k],
        role: admin ? "admin" : "usuario",
      },
    );
    ids[k] = u._id;
  }
  // usuarios de relleno para que la tabla de usuarios tenga varias páginas (10 por página)
  for (let i = 0; i < 12; i++) {
    const u = await createUser(
      { db },
      {
        dni: `${n++}A`,
        nombre: `Relleno ${run} ${i}`,
        email: `ad.relleno${i}.${run}@example.com`,
        role: "usuario",
      },
    );
    ids[`relleno${i}`] = u._id;
  }
  const c = await openAccount({ db }, ids.ana!);
  anaCuenta = { id: c._id, iban: c.iban };
  await postOperation(
    { client, db },
    {
      idempotencyKey: `e2e-ad-${run}`,
      tipo: "deposito",
      concepto: "Depósito de prueba",
      actor: "system",
      legs: [{ accountId: c._id, amountCents: 10000 }],
    },
  );
  const ana = { userId: ids.ana!, role: "usuario" as const };
  loanId = (
    await requestLoan({ client, db }, ana, {
      cuentaId: c._id,
      cantidadCents: 50000,
      meses: 12,
      tipo: "personal",
    })
  )._id;
  await createMandate({ client, db }, ana, {
    cuentaId: c._id,
    referenciaMandato: MANDATE_REF,
    empresa: "Luz SA",
  });
});

test.afterAll(async () => {
  const db = client.db(E2E_DB);
  const userIds = Object.values(ids);
  const cuentas = (
    await db
      .collection("cuenta")
      .find({ usuario_id: { $in: userIds as never[] } })
      .toArray()
  ).map((c) => c._id);
  await db
    .collection("auditoriaImpersonacion")
    .deleteMany({ admin_id: { $in: userIds as never[] } });
  await db.collection("solicitudPrestamo").deleteMany({ usuario_id: { $in: userIds as never[] } });
  await db.collection("domiciliacion").deleteMany({ cuenta_id: { $in: cuentas as never[] } });
  await db.collection("movimiento").deleteMany({ cuenta_id: { $in: cuentas as never[] } });
  await db.collection("cuenta").deleteMany({ _id: { $in: cuentas as never[] } });
  await db.collection("magicLinkToken").deleteMany({ usuario_id: { $in: userIds as never[] } });
  await db.collection("usuario").deleteMany({ _id: { $in: userIds as never[] } });
  await client.close();
});

async function loginAs(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext({ baseURL: E2E_URL })).newPage();
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByRole("button", { name: "Enviarme el enlace" }).click();
  // El indicador «Compiling…» de Next en desarrollo también es role="status": se filtra por el texto.
  await expect(page.getByRole("status").filter({ hasText: "recibirás un enlace" })).toBeVisible();
  const base = `http://localhost:${env.MAILPIT_UI_PORT ?? "8025"}`;
  const found = (await (
    await fetch(`${base}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
  ).json()) as { messages: { ID: string }[] };
  const msg = (await (await fetch(`${base}/api/v1/message/${found.messages[0]!.ID}`)).json()) as {
    Text: string;
  };
  await page.goto(/(http\S+\/api\/auth\/verify\?token=[\w-]+)/.exec(msg.Text)![1]!);
  return page;
}

const TABLAS = {
  usuarios: "Usuarios",
  cuentas: "Cuentas",
  prestamos: "Solicitudes de préstamo pendientes",
  mandatos: "Mandatos activos",
} as const;

/** Busca una fila en SU tabla del panel (el nombre de Ana sale en varias) recorriendo sus páginas con «Siguiente →». */
async function showRow(page: Page, seccion: keyof typeof TABLAS, row: RegExp) {
  const nav = page.getByRole("navigation", { name: `Paginación de ${seccion}` });
  const rows = () =>
    page.getByRole("table", { name: TABLAS[seccion] }).getByRole("row", { name: row });
  for (let i = 0; i < 40; i++) {
    if ((await rows().count()) > 0) break;
    const next = nav.getByRole("link", { name: /Siguiente/ });
    if ((await next.count()) === 0) break;
    const before = await nav.innerText();
    await next.click();
    await expect(nav).not.toHaveText(before);
  }
  await expect(rows().first()).toBeVisible();
}

test("panel admin, impersonación en solo lectura con banner y auditoría, y permisos", async ({
  browser,
}) => {
  const admin = await loginAs(browser, emails.admin);
  const bruno = await loginAs(browser, emails.bruno);
  const db = client.db(E2E_DB);
  const saldo = async () =>
    (await db.collection("cuenta").findOne({ _id: anaCuenta.id as never }))!.saldoCents;
  const audits = () =>
    db
      .collection("auditoriaImpersonacion")
      .find({ admin_id: ids.admin as never })
      .toArray();

  // Un usuario normal no entra al panel ni impersona (y no deja rastro)
  await bruno.goto("/admin");
  await expect(bruno).toHaveURL(`${E2E_URL}/`);
  expect((await bruno.request.post(`/api/admin/impersonar/${ids.ana}`)).status()).toBe(403);
  expect((await bruno.request.get("/api/admin/usuarios")).status()).toBe(403);
  expect(await audits()).toHaveLength(0);

  // El admin ve usuarios (sin DNI), cuentas, préstamos pendientes y mandatos activos
  await admin.goto("/");
  await admin.getByRole("link", { name: "Panel de administración" }).click();
  await expect(admin.getByRole("heading", { name: "Panel de administración" })).toBeVisible();
  const usuarios = admin.getByRole("table", { name: "Usuarios" });

  // Paginación visual: 10 por página, «Siguiente/Anterior» y página en la URL; páginas inválidas no rompen el panel
  const navUsuarios = admin.getByRole("navigation", { name: "Paginación de usuarios" });
  await expect(navUsuarios).toContainText(/Página 1 de [2-9]/);
  await expect(usuarios.getByRole("row")).toHaveCount(11); // cabecera + 10
  await navUsuarios.getByRole("link", { name: /Siguiente/ }).click();
  await expect(admin).toHaveURL(/\/admin\?usuarios=2$/);
  await expect(navUsuarios).toContainText(/Página 2 de/);
  await navUsuarios.getByRole("link", { name: /Anterior/ }).click();
  await expect(admin).toHaveURL(/\/admin$/);
  await admin.goto("/admin?usuarios=abc&cuentas=-3");
  await expect(navUsuarios).toContainText(/Página 1 de/);
  await admin.goto("/admin?usuarios=999");
  await expect(navUsuarios).toContainText(/Página (\d+) de \1\b/); // pide una que no existe: muestra la última

  await admin.goto("/admin");
  await showRow(admin, "usuarios", new RegExp(nombres.ana));
  await expect(usuarios.getByRole("row", { name: new RegExp(nombres.ana) })).toContainText(
    emails.ana,
  );
  await showRow(admin, "cuentas", new RegExp(anaCuenta.iban));
  await expect(
    admin
      .getByRole("table", { name: "Cuentas" })
      .getByRole("row", { name: new RegExp(anaCuenta.iban) }),
  ).toContainText("100,00 €");
  await showRow(admin, "prestamos", new RegExp(`${nombres.ana}.*Personal`));
  await showRow(admin, "mandatos", new RegExp(MANDATE_REF));
  expect(await admin.content()).not.toMatch(/\d{8}[A-Z]\b.*DNI|DNI/); // el DNI no se muestra en ninguna parte
  const lista = (await (await admin.request.get("/api/admin/usuarios?size=100")).json()) as {
    usuarios: Record<string, unknown>[];
  };
  expect(lista.usuarios.every((u) => !("dni" in u))).toBe(true);
  const pend = (await (await admin.request.get("/api/admin/prestamos")).json()) as {
    prestamos: { id: string }[];
  };
  expect(pend.prestamos.map((p) => p.id)).toContain(loanId);

  // Cargo de mandato desde el panel
  await showRow(admin, "mandatos", new RegExp(MANDATE_REF));
  const cargo = admin.getByLabel(new RegExp(`Importe del cargo.*${MANDATE_REF}`));
  await cargo.fill("45");
  await cargo.press("Enter");
  await expect(admin.getByText("Cargo emitido.")).toBeVisible();
  expect(await saldo()).toBe(5500);

  // Impersonar a Ana: banner, sus cuentas y auditoría con inicio
  await showRow(admin, "usuarios", new RegExp(nombres.ana));
  await admin.getByRole("button", { name: `Impersonar a ${nombres.ana}` }).click();
  await expect(admin).toHaveURL(/\/cuentas$/);
  const banner = admin.getByTestId("impersonation-banner");
  await expect(banner).toContainText("solo lectura");
  await expect(banner).toContainText(nombres.ana);
  await expect(admin.getByRole("cell", { name: anaCuenta.iban })).toBeVisible();
  let rows = await audits();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ usuario_id: ids.ana });
  expect(rows[0]!.inicio).toBeTruthy();
  expect(rows[0]!.fin).toBeUndefined();

  // El banner sigue en las demás pantallas
  for (const path of [
    "/tarjetas",
    "/mandatos",
    "/tributos",
    "/prestamos",
    `/cuentas/${anaCuenta.id}`,
  ]) {
    await admin.goto(path);
    await expect(admin.getByTestId("impersonation-banner")).toBeVisible();
  }

  // Solo lectura: por API y desde la pantalla, 403 IMPERSONATION_READ_ONLY y nada cambia
  const write = await admin.request.post("/api/transferencias", {
    headers: { "Idempotency-Key": randomUUID() },
    data: { origenId: anaCuenta.id, ibanDestino: anaCuenta.iban, importeCents: 100 },
  });
  expect(write.status()).toBe(403);
  expect(await write.json()).toMatchObject({ code: "IMPERSONATION_READ_ONLY" });
  for (const [path, data] of [
    ["/api/retiradas", { cuentaId: anaCuenta.id, importeCents: 100 }],
    ["/api/cuentas", {}],
    ["/api/tarjetas", { cuentaId: anaCuenta.id, tipo: "debito", limiteCents: 100 }],
    ["/api/prestamos", { cuentaId: anaCuenta.id, cantidadCents: 100, meses: 1, tipo: "coche" }],
    ["/api/auth/logout", {}],
  ] as const) {
    const r = await admin.request.post(path, {
      headers: { "Idempotency-Key": randomUUID() },
      data,
    });
    expect(r.status(), path).toBe(403);
    expect((await r.json()).code, path).toBe("IMPERSONATION_READ_ONLY");
  }
  await admin.goto(`/cuentas/${anaCuenta.id}`);
  await admin.getByLabel("Importe a retirar (€)").fill("10");
  await admin.getByRole("button", { name: "Retirar" }).click();
  await expect(
    admin.getByRole("alert").filter({ hasText: "impersonación en solo lectura" }),
  ).toBeVisible();
  expect(await saldo()).toBe(5500);
  expect((await admin.request.get("/api/admin/usuarios")).status()).toBe(403); // el panel espera a la salida

  // Salir: el banner desaparece y la auditoría registra el fin
  await admin.getByRole("button", { name: "Salir de la impersonación" }).click();
  await expect(admin).toHaveURL(/\/admin$/);
  await expect(admin.getByTestId("impersonation-banner")).toHaveCount(0);
  rows = await audits();
  expect(rows).toHaveLength(1);
  expect(rows[0]!.fin).toBeTruthy();
  expect((await admin.request.get("/api/admin/usuarios")).status()).toBe(200);
  expect((await admin.request.post("/api/admin/impersonar/salir")).status()).toBe(409); // ya no hay nada de lo que salir

  // Validar un préstamo desde el panel (rechazo con motivo) y la aprobación por API
  await admin.goto("/admin");
  await showRow(admin, "prestamos", new RegExp(`${nombres.ana}.*Personal`));
  await admin
    .getByLabel(new RegExp(`Motivo del rechazo \\(${nombres.ana}\\)`))
    .fill("Ingresos insuficientes");
  // otras pruebas en paralelo también dejan solicitudes pendientes: se actúa solo sobre la fila de Ana
  const fila = admin.getByRole("row", { name: new RegExp(`${nombres.ana}.*Personal`) });
  await fila.getByRole("button", { name: "Rechazar", exact: true }).click();
  await expect(
    admin.getByRole("row", { name: new RegExp(`${nombres.ana}.*Personal`) }),
  ).toHaveCount(0);
  expect(await db.collection("solicitudPrestamo").findOne({ _id: loanId as never })).toMatchObject({
    estado: "rechazado",
    motivoRechazo: "Ingresos insuficientes",
  });
});
