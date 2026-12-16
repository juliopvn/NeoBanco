import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { auditCreate } from "../../src/domain/audit";
import { createUser, openAccount } from "../../src/infrastructure/accounts";
import { postOperation } from "../../src/infrastructure/ledger";
import { ensureSchema } from "../../src/infrastructure/schema";
import { E2E_DB, E2E_URL } from "../helpers/e2e";
import { loadLocalEnv } from "../helpers/envExample";

const env = loadLocalEnv();
const run = randomUUID().slice(0, 8);
const emails = {
  ana: `mt.ana.${run}@example.com`,
  bruno: `mt.bruno.${run}@example.com`,
  admin: `mt.admin.${run}@example.com`,
};
let client: MongoClient;
const userIds: string[] = [];
let anaId = "";
let anaCuenta = { id: "", iban: "" };
const tributoId = randomUUID();
const MANDATE_REF = `MND-${run}`;

test.beforeAll(async () => {
  client = await new MongoClient(env.MONGODB_URI!, { serverSelectionTimeoutMS: 3000 }).connect();
  const db = client.db(E2E_DB);
  await ensureSchema(db);
  let n = 70000000 + Math.floor(Math.random() * 900000);
  for (const [k, email] of Object.entries(emails)) {
    const admin = k === "admin";
    const u = await createUser(
      { db },
      {
        ...(admin ? {} : { dni: `${n++}M` }),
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
  await postOperation(
    { client, db },
    {
      idempotencyKey: `e2e-mt-${run}`,
      tipo: "deposito",
      concepto: "Depósito de prueba",
      actor: "system",
      legs: [{ accountId: c._id, amountCents: 10000 }],
    },
  );
  await db.collection("tributo").insertOne({
    _id: tributoId as never,
    ...auditCreate("e2e", new Date()),
    emisora: `IBI ${run}`,
    ayto: "Ayuntamiento de Prueba",
  });
});

test.afterAll(async () => {
  const db = client.db(E2E_DB);
  const cuentas = (
    await db
      .collection("cuenta")
      .find({ usuario_id: { $in: userIds as never[] } })
      .toArray()
  ).map((c) => c._id);
  await db.collection("pagoTributo").deleteMany({ cuenta_id: { $in: cuentas as never[] } });
  await db.collection("domiciliacion").deleteMany({ cuenta_id: { $in: cuentas as never[] } });
  await db.collection("tributo").deleteMany({ _id: tributoId as never });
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

test("mandatos y tributos: cuenta visible, cargo del admin, cancelación, pago, justificante y acceso ajeno", async ({
  browser,
}) => {
  const ana = await loginAs(browser, emails.ana);
  const bruno = await loginAs(browser, emails.bruno);
  const admin = await loginAs(browser, emails.admin);
  const db = client.db(E2E_DB);
  const saldo = async () =>
    (await db.collection("cuenta").findOne({ _id: anaCuenta.id as never }))!.saldoCents;

  // mandato con la cuenta visible
  await ana.goto("/mandatos");
  await expect(ana.getByText("Aún no tienes mandatos.")).toBeVisible();
  await ana.getByLabel("Referencia del mandato").fill(MANDATE_REF);
  await ana.getByLabel("Empresa").fill("Luz SA");
  await ana.getByRole("button", { name: "Crear mandato" }).click();
  const row = ana.getByRole("row", { name: new RegExp(MANDATE_REF) });
  await expect(row).toContainText(anaCuenta.iban);
  await expect(row).toContainText("activa");
  const mandatoId = (await db
    .collection("domiciliacion")
    .findOne({ referenciaMandato: MANDATE_REF }))!._id as unknown as string;

  // la referencia no se puede repetir
  await ana.getByLabel("Referencia del mandato").fill(MANDATE_REF);
  await ana.getByLabel("Empresa").fill("Otra SA");
  await ana.getByRole("button", { name: "Crear mandato" }).click();
  await expect(ana.getByRole("alert").filter({ hasText: "ya existe" })).toBeVisible();

  // cargo del admin: solo admin, con clave de idempotencia
  const cargo = (page: Page, key: string, importeCents: number) =>
    page.request.post(`/api/admin/mandatos/${mandatoId}/cargos`, {
      headers: { "Idempotency-Key": key },
      data: { importeCents },
    });
  expect((await cargo(ana, randomUUID(), 100)).status()).toBe(403);
  expect((await cargo(bruno, randomUUID(), 100)).status()).toBe(403);
  const k = randomUUID();
  const ok = await cargo(admin, k, 4500);
  expect(ok.status()).toBe(201);
  expect((await cargo(admin, k, 4500)).status()).toBe(200); // repetido: sin segundo cargo
  expect(await saldo()).toBe(5500);
  expect(
    (
      await admin.request.post(`/api/admin/mandatos/${mandatoId}/cargos`, {
        data: { importeCents: 100 },
      })
    ).status(),
  ).toBe(400); // sin clave
  expect((await cargo(admin, randomUUID(), 5501)).status()).toBe(422); // sin saldo

  // cancelar y volver a cobrar
  await ana.getByRole("button", { name: `Cancelar mandato ${MANDATE_REF}` }).click();
  await expect(ana.getByRole("row", { name: new RegExp(MANDATE_REF) })).toContainText("cancelada");
  const rechazo = await cargo(admin, randomUUID(), 100);
  expect(rechazo.status()).toBe(422);
  expect(await rechazo.json()).toMatchObject({ code: "MANDATE_CANCELLED" });
  expect(await saldo()).toBe(5500);

  // tributo: pago con cuenta visible y justificante
  await ana.goto("/tributos");
  await ana.getByLabel("Referencia").fill("REF-123");
  await ana.getByLabel("Importe (€)").fill("30");
  await ana.getByRole("button", { name: "Pagar" }).click();
  await expect(ana.getByText("Pago realizado.")).toBeVisible();
  const fila = ana.getByRole("row", { name: /REF-123/ });
  await expect(fila).toContainText(anaCuenta.iban);
  await expect(fila).toContainText("30,00 €");
  expect(await saldo()).toBe(2500);

  const href = await fila.getByRole("link", { name: "Descargar PDF" }).getAttribute("href");
  const pdf = await ana.request.get(href!);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

  // sin saldo
  await ana.getByLabel("Referencia").fill("REF-999");
  await ana.getByLabel("Importe (€)").fill("25,01");
  await ana.getByRole("button", { name: "Pagar" }).click();
  await expect(ana.getByRole("alert").filter({ hasText: "saldo insuficiente" })).toBeVisible();
  expect(await saldo()).toBe(2500);

  // justificante ajeno: Bruno (404) y el admin (403, no es ruta de admin) no lo reciben; sin sesión tampoco (401)
  expect((await bruno.request.get(href!)).status()).toBe(404);
  expect((await admin.request.get(href!)).status()).toBe(403); // el admin no usa las rutas de usuario
  const anon = await browser.newContext({ baseURL: E2E_URL });
  expect((await anon.request.get(href!, { maxRedirects: 0 })).status()).toBe(401);
  await anon.close();
});
