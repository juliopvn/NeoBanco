import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createUser, openAccount } from "../../src/infrastructure/accounts";
import { postOperation } from "../../src/infrastructure/ledger";
import { ensureSchema } from "../../src/infrastructure/schema";
import { looksLikeCardNumber } from "../helpers/cardNumbers";
import { E2E_DB, E2E_URL } from "../helpers/e2e";
import { loadLocalEnv } from "../helpers/envExample";

const env = loadLocalEnv();
const run = randomUUID().slice(0, 8);
const emails = { ana: `tj.ana.${run}@example.com`, bruno: `tj.bruno.${run}@example.com` };
let client: MongoClient;
const ids: string[] = [];
let anaId = "";
let anaCuenta = "";

test.beforeAll(async () => {
  client = await new MongoClient(env.MONGODB_URI!, { serverSelectionTimeoutMS: 3000 }).connect();
  const db = client.db(E2E_DB);
  await ensureSchema(db);
  let n = 60000000 + Math.floor(Math.random() * 900000);
  for (const [k, email] of Object.entries(emails)) {
    const u = await createUser({ db }, { dni: `${n++}T`, nombre: "E2E", email, role: "usuario" });
    ids.push(u._id);
    if (k === "ana") anaId = u._id;
  }
  anaCuenta = (await openAccount({ db }, anaId))._id;
  await postOperation(
    { client, db },
    {
      idempotencyKey: `e2e-tj-${run}`,
      tipo: "deposito",
      concepto: "Depósito de prueba",
      actor: "system",
      legs: [{ accountId: anaCuenta, amountCents: 100000 }],
    },
  );
});

test.afterAll(async () => {
  const db = client.db(E2E_DB);
  const cuentas = (
    await db
      .collection("cuenta")
      .find({ usuario_id: { $in: ids as never[] } })
      .toArray()
  ).map((c) => c._id);
  const tarjetas = (
    await db
      .collection("tarjeta")
      .find({ cuenta_id: { $in: cuentas as never[] } })
      .toArray()
  ).map((c) => c._id);
  await db.collection("tarjetaMovimiento").deleteMany({ tarjeta_id: { $in: tarjetas as never[] } });
  await db.collection("tarjeta").deleteMany({ _id: { $in: tarjetas as never[] } });
  await db.collection("movimiento").deleteMany({ cuenta_id: { $in: cuentas as never[] } });
  await db.collection("cuenta").deleteMany({ _id: { $in: cuentas as never[] } });
  await db.collection("magicLinkToken").deleteMany({ usuario_id: { $in: ids as never[] } });
  await db.collection("usuario").deleteMany({ _id: { $in: ids as never[] } });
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

async function createCard(page: Page, tipo: "debito" | "credito", limite: string) {
  await page.getByLabel("Tipo").selectOption(tipo);
  await page.getByLabel("Límite (€)").fill(limite);
  await page.getByRole("button", { name: "Crear tarjeta" }).click();
}
async function buy(page: Page, comercio: string, importe: string) {
  await page.getByLabel("Comercio").fill(comercio);
  await page.getByLabel("Importe (€)").fill(importe);
  await page.getByRole("button", { name: "Pagar" }).click();
}

test("tarjetas: alta, compras de débito y crédito, límites, liquidación, cancelación y tarjeta ajena", async ({
  browser,
}) => {
  const ana = await loginAs(browser, emails.ana);
  const bruno = await loginAs(browser, emails.bruno);

  await ana.goto("/tarjetas");
  await expect(ana.getByText("Aún no tienes tarjetas.")).toBeVisible();
  await createCard(ana, "debito", "50");
  await expect(ana.getByRole("row")).toHaveCount(2);
  await createCard(ana, "credito", "200");
  await expect(ana.getByRole("row")).toHaveCount(3);
  await expect(ana.getByRole("cell", { name: /^•••• \d{4}$/ })).toHaveCount(2);

  // la API no expone nunca un número completo
  const lista = JSON.stringify(await (await ana.request.get("/api/tarjetas")).json());
  expect(looksLikeCardNumber(lista)).toBe(false);

  // débito: compra dentro del límite diario, otra que lo supera
  await ana
    .getByRole("row", { name: /Débito/ })
    .getByRole("link")
    .click();
  await buy(ana, "Supermercado", "30");
  await expect(ana.getByText("Compra realizada.")).toBeVisible();
  await expect(ana.getByRole("cell", { name: "Supermercado" })).toBeVisible();
  await expect(ana.getByText("Gastado hoy (UTC): 30,00 €")).toBeVisible();
  await buy(ana, "Gasolinera", "20,01");
  await expect(ana.getByRole("alert").filter({ hasText: "límite diario" })).toBeVisible();
  await buy(ana, "Gasolinera", "20");
  await expect(ana.getByText("Gastado hoy (UTC): 50,00 €")).toBeVisible();

  // crédito: acumula sin tocar la cuenta, supera el límite, liquida
  await ana.goto("/tarjetas");
  await ana
    .getByRole("row", { name: /Crédito/ })
    .getByRole("link")
    .click();
  await buy(ana, "Electrónica", "150");
  await expect(ana.getByText("Dispuesto: 150,00 €")).toBeVisible();
  await buy(ana, "Viaje", "50,01");
  await expect(ana.getByRole("alert").filter({ hasText: "límite de crédito" })).toBeVisible();
  await ana.getByRole("button", { name: "Liquidar crédito dispuesto" }).click();
  await expect(ana.getByText("Liquidado: 150,00 € cargados en tu cuenta.")).toBeVisible();
  await expect(ana.getByText("Dispuesto: 0,00 €")).toBeVisible();
  await expect(ana.getByRole("cell", { name: "Sí" })).toHaveCount(1);

  // la cuenta refleja el cargo del débito (50) y la liquidación (150): 1000 - 200
  const db = client.db(E2E_DB);
  expect((await db.collection("cuenta").findOne({ _id: anaCuenta as never }))!.saldoCents).toBe(
    80000,
  );

  // cancelar el crédito (ya sin deuda) y comprobar que no admite más compras
  await ana.getByRole("button", { name: "Cancelar tarjeta" }).click();
  await expect(ana.getByText("Estado: cancelada")).toBeVisible();
  await expect(ana.getByRole("button", { name: "Pagar" })).toHaveCount(0);

  // Bruno no ve ni opera las tarjetas de Ana
  const tarjetas = (
    (await (await ana.request.get("/api/tarjetas")).json()) as { tarjetas: { id: string }[] }
  ).tarjetas;
  const ajena = tarjetas[0]!.id;
  expect((await bruno.request.get(`/api/tarjetas/${ajena}/movimientos`)).status()).toBe(404);
  const compra = await bruno.request.post(`/api/tarjetas/${ajena}/compras`, {
    headers: { "Idempotency-Key": randomUUID() },
    data: { concepto: "x", importeCents: 100 },
  });
  expect(compra.status()).toBe(404);
  await bruno.goto(`/tarjetas/${ajena}`);
  await expect(bruno.getByText("This page could not be found")).toBeVisible();
  expect(
    ((await (await bruno.request.get("/api/tarjetas")).json()) as { tarjetas: unknown[] }).tarjetas,
  ).toHaveLength(0);
});
