import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { expect, test, type Page } from "@playwright/test";
import { createUser, openAccount } from "../../src/infrastructure/accounts";
import { startDeposit } from "../../src/infrastructure/deposits";
import { ensureSchema } from "../../src/infrastructure/schema";
import { E2E_DB, E2E_URL } from "../helpers/e2e";
import { loadLocalEnv } from "../helpers/envExample";
import { fakeGateway, signedEvent } from "../helpers/stripe";

const env = loadLocalEnv();
const email = `dep.${randomUUID().slice(0, 8)}@example.com`;
let client: MongoClient;
let userId = "";
let cuentaId = "";

test.beforeAll(async () => {
  client = await new MongoClient(env.MONGODB_URI!, { serverSelectionTimeoutMS: 3000 }).connect();
  const db = client.db(E2E_DB);
  await ensureSchema(db);
  const dni = `${String(50000000 + Math.floor(Math.random() * 9999999))}D`;
  userId = (await createUser({ db }, { dni, nombre: "E2E", email, role: "usuario" }))._id;
  cuentaId = (await openAccount({ db }, userId))._id;
});

test.afterAll(async () => {
  const db = client.db(E2E_DB);
  await db.collection("depositoStripe").deleteMany({ cuenta_id: cuentaId as never });
  await db.collection("movimiento").deleteMany({ cuenta_id: cuentaId as never });
  await db.collection("cuenta").deleteMany({ _id: cuentaId as never });
  await db.collection("magicLinkToken").deleteMany({ usuario_id: userId as never });
  await db.collection("usuario").deleteMany({ _id: userId as never });
  await client.close();
});

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByRole("button", { name: "Enviarme el enlace" }).click();
  // El indicador «Compiling…» de Next en desarrollo también es role="status": se filtra por el texto.
  await expect(page.getByRole("status").filter({ hasText: "recibirás un enlace" })).toBeVisible();
  const base = `http://localhost:${env.MAILPIT_UI_PORT ?? "8025"}`;
  const found = (await (
    await fetch(`${base}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
  ).json()) as {
    messages: { ID: string }[];
  };
  const msg = (await (await fetch(`${base}/api/v1/message/${found.messages[0]!.ID}`)).json()) as {
    Text: string;
  };
  await page.goto(/(http\S+\/api\/auth\/verify\?token=[\w-]+)/.exec(msg.Text)![1]!);
}

test("depósito: el webhook firmado abona una sola vez; sin firma o con firma falsa se rechaza; retiradas", async ({
  page,
  request,
}) => {
  await login(page);
  const db = client.db(E2E_DB);

  // sin claves de Stripe en local, iniciar el pago da 503 claro (no un 500)
  const sinClaves = await page.request.post("/api/depositos", {
    data: { cuentaId, importeCents: 5000 },
  });
  expect(sinClaves.status()).toBe(503);
  expect(await sinClaves.json()).toMatchObject({ code: "SERVICE_UNAVAILABLE" });

  // depósito pendiente creado con el servicio y una pasarela falsa (no hay red)
  const gw = fakeGateway();
  const { checkoutUrl } = await startDeposit(
    { client, db },
    gw,
    { userId, role: "usuario" },
    { cuentaId, importeCents: 5000 },
    E2E_URL,
  );
  const sessionId = checkoutUrl.split("/").pop()!;
  await page.goto(`/cuentas/${cuentaId}?deposito=ok`);
  await expect(page.getByText("Pago recibido por Stripe")).toBeVisible();
  await expect(page.getByText("Saldo: 0,00 €")).toBeVisible(); // volver de Stripe no abona nada

  // firma falsa y ausente: 400 y el saldo no cambia
  const ev = signedEvent("checkout.session.completed", sessionId, 5000);
  const bad = await request.post("/api/stripe/webhook", {
    data: ev.payload,
    headers: { "stripe-signature": "t=1,v1=00", "content-type": "application/json" },
  });
  expect(bad.status()).toBe(400);
  expect(await bad.json()).toMatchObject({ code: "INVALID_SIGNATURE" });
  const none = await request.post("/api/stripe/webhook", {
    data: ev.payload,
    headers: { "content-type": "application/json" },
  });
  expect(none.status()).toBe(400);
  await page.reload();
  await expect(page.getByText("Saldo: 0,00 €")).toBeVisible();

  // el mismo evento firmado 3 veces: abona una vez
  for (let i = 0; i < 3; i++) {
    const ok = await request.post("/api/stripe/webhook", {
      data: ev.payload,
      headers: { "stripe-signature": ev.signature, "content-type": "application/json" },
    });
    expect(ok.status()).toBe(200);
  }
  await page.reload();
  await expect(page.getByText("Saldo: 50,00 €")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Depósito con tarjeta (Stripe)" })).toHaveCount(1);

  // retirada desde la UI y rechazo por saldo
  await page.getByLabel("Importe a retirar (€)").fill("20");
  await page.getByRole("button", { name: "Retirar" }).click();
  await expect(page.getByText("Retirada realizada.")).toBeVisible();
  await expect(page.getByText("Saldo: 30,00 €")).toBeVisible();
  await page.getByLabel("Importe a retirar (€)").fill("30,01");
  await page.getByRole("button", { name: "Retirar" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "saldo insuficiente" })).toBeVisible();
  await expect(page.getByText("Saldo: 30,00 €")).toBeVisible();
});
