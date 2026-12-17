import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createUser, openAccount } from "../../src/infrastructure/accounts";
import { ensureSchema } from "../../src/infrastructure/schema";
import { E2E_DB, E2E_URL } from "../helpers/e2e";
import { loadLocalEnv } from "../helpers/envExample";

const env = loadLocalEnv();
const run = randomUUID().slice(0, 8);
const emails = {
  ana: `pr.ana.${run}@example.com`,
  bruno: `pr.bruno.${run}@example.com`,
  admin: `pr.admin.${run}@example.com`,
};
let client: MongoClient;
const userIds: string[] = [];
let anaId = "";
let anaCuenta = { id: "", iban: "" };
const PDF = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n");

test.beforeAll(async () => {
  client = await new MongoClient(env.MONGODB_URI!, { serverSelectionTimeoutMS: 3000 }).connect();
  const db = client.db(E2E_DB);
  await ensureSchema(db);
  let n = 80000000 + Math.floor(Math.random() * 900000);
  for (const [k, email] of Object.entries(emails)) {
    const admin = k === "admin";
    const u = await createUser(
      { db },
      {
        ...(admin ? {} : { dni: `${n++}P` }),
        nombre: "E2E",
        email,
        role: admin ? "admin" : "usuario",
      },
    );
    userIds.push(u._id);
    if (k === "ana") anaId = u._id;
  }
  const c = await openAccount({ db }, anaId);
  anaCuenta = { id: c._id, iban: c.iban };
});

test.afterAll(async () => {
  const db = client.db(E2E_DB);
  const cuentas = (
    await db
      .collection("cuenta")
      .find({ usuario_id: { $in: userIds as never[] } })
      .toArray()
  ).map((c) => c._id);
  await db.collection("solicitudPrestamo").deleteMany({ usuario_id: { $in: userIds as never[] } });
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

async function request(page: Page, tipo: string, cantidad: string, meses: string) {
  await page.getByLabel("Tipo").selectOption(tipo);
  await page.getByLabel(/^Cantidad/).fill(cantidad);
  await page.getByLabel(/^Meses/).fill(meses);
  await page.getByRole("button", { name: "Solicitar" }).click();
}

test("préstamos: solicitar, adjuntar, aprobar, aceptar y abonar; rechazo con motivo; permisos", async ({
  browser,
}) => {
  const ana = await loginAs(browser, emails.ana);
  const bruno = await loginAs(browser, emails.bruno);
  const admin = await loginAs(browser, emails.admin);
  const db = client.db(E2E_DB);
  const saldo = async () =>
    (await db.collection("cuenta").findOne({ _id: anaCuenta.id as never }))!.saldoCents;

  // Solicitud con TIN visible
  await ana.goto("/prestamos");
  await expect(ana.getByText("Aún no has solicitado ningún préstamo.")).toBeVisible();
  await request(ana, "personal", "1000", "12");
  const row = ana.getByRole("row", { name: /Personal/ });
  await expect(row).toContainText("1.000,00 €");
  await expect(row).toContainText("8 %");
  await expect(row).toContainText("solicitado");
  await expect(row).toContainText(anaCuenta.iban);
  const loanId = (await db
    .collection("solicitudPrestamo")
    .findOne({ usuario_id: anaId as never, tipo: "personal" }))!._id as unknown as string;

  // Límites en el servidor
  const bad = await ana.request.post("/api/prestamos", {
    data: { cuentaId: anaCuenta.id, cantidadCents: 100000, meses: 481, tipo: "personal" },
  });
  expect(bad.status()).toBe(400);

  // Detalle: resumen y cuadro (100000 a 12 meses al 8 %: cuota 86,99; total 1.043,86)
  await row.getByRole("link").click();
  await expect(ana.getByText("86,99 €").first()).toBeVisible();
  await expect(ana.getByText("1.043,86 €")).toBeVisible();
  await ana.getByText("Ver cuadro de amortización completo").click();
  await expect(
    ana.getByRole("table", { name: /Cuadro de amortización/ }).getByRole("row"),
  ).toHaveCount(13); // cabecera + 12 meses
  expect(await saldo()).toBe(0); // el cuadro es informativo

  // Adjuntos: válido, inválido; el solicitante y el admin descargan; otro usuario no
  await ana
    .getByLabel(/^Adjuntar documento/)
    .setInputFiles({ name: "nómina.pdf", mimeType: "application/pdf", buffer: PDF });
  await ana.getByRole("button", { name: "Adjuntar", exact: true }).click();
  const docLink = ana.getByRole("link", { name: "nómina.pdf" });
  await expect(docLink).toBeVisible();
  const href = (await docLink.getAttribute("href"))!;
  expect((await ana.request.get(href)).status()).toBe(200);
  const fromAdmin = await admin.request.get(href);
  expect(fromAdmin.status()).toBe(200);
  expect((await fromAdmin.body()).subarray(0, 5).toString()).toBe("%PDF-");
  expect((await bruno.request.get(href)).status()).toBe(404);
  await ana.getByLabel(/^Adjuntar documento/).setInputFiles({
    name: "malo.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("esto no es un pdf"),
  });
  await ana.getByRole("button", { name: "Adjuntar", exact: true }).click();
  await expect(ana.getByRole("alert").filter({ hasText: "no coincide con su tipo" })).toBeVisible();

  // Permisos de validación
  const aprobar = (p: Page) => p.request.post(`/api/admin/prestamos/${loanId}/aprobar`);
  expect((await aprobar(ana)).status()).toBe(403); // ni siquiera la suya
  expect((await aprobar(bruno)).status()).toBe(403);
  expect(
    (
      await ana.request.post(`/api/prestamos/${loanId}/aceptar`, {
        headers: { "Idempotency-Key": randomUUID() },
      })
    ).status(),
  ).toBe(409); // aún solicitado

  // Aprobar y aceptar: abono atómico y una sola vez
  expect((await aprobar(admin)).status()).toBe(200);
  expect((await aprobar(admin)).status()).toBe(409);
  await ana.reload();
  await expect(ana.getByText("Estado: aprobado")).toBeVisible();
  await ana.getByRole("button", { name: "Aceptar préstamo" }).click();
  await expect(ana.getByText("Estado: aceptado")).toBeVisible();
  expect(await saldo()).toBe(100000);
  expect(
    await db
      .collection("movimiento")
      .countDocuments({ cuenta_id: anaCuenta.id as never, tipo: "prestamo" }),
  ).toBe(1);
  expect(
    (
      await ana.request.post(`/api/prestamos/${loanId}/aceptar`, {
        headers: { "Idempotency-Key": randomUUID() },
      })
    ).status(),
  ).toBe(409);
  expect(await saldo()).toBe(100000);
  // ya no se pueden adjuntar documentos
  await expect(ana.getByLabel(/^Adjuntar documento/)).toHaveCount(0);

  // Rechazo con motivo
  await ana.goto("/prestamos");
  await request(ana, "coche", "500", "6");
  await expect(ana.getByRole("row", { name: /Coche/ })).toContainText("solicitado");
  const cocheId = (await db
    .collection("solicitudPrestamo")
    .findOne({ usuario_id: anaId as never, tipo: "coche" }))!._id as unknown as string;
  const sinMotivo = await admin.request.post(`/api/admin/prestamos/${cocheId}/rechazar`, {
    data: {},
  });
  expect(sinMotivo.status()).toBe(400);
  const rechazo = await admin.request.post(`/api/admin/prestamos/${cocheId}/rechazar`, {
    data: { motivo: "Ingresos insuficientes" },
  });
  expect(rechazo.status()).toBe(200);
  await ana.goto(`/prestamos/${cocheId}`);
  await expect(ana.getByText("Estado: rechazado")).toBeVisible();
  await expect(ana.getByText("Motivo del rechazo: Ingresos insuficientes")).toBeVisible();

  // Préstamo ajeno
  expect((await bruno.request.get(`/api/prestamos/${loanId}`)).status()).toBe(404);
  await bruno.goto(`/prestamos/${loanId}`);
  await expect(bruno.getByText("This page could not be found")).toBeVisible();
  expect((await admin.request.get("/api/prestamos")).status()).toBe(403); // rutas de usuario
});
