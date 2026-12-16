import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createUser } from "../../src/infrastructure/accounts";
import { startDeposit } from "../../src/infrastructure/deposits";
import { ensureSchema } from "../../src/infrastructure/schema";
import { E2E_DB, E2E_URL } from "../helpers/e2e";
import { loadLocalEnv } from "../helpers/envExample";
import { fakeGateway, signedEvent } from "../helpers/stripe";

const env = loadLocalEnv();
const run = randomUUID().slice(0, 8);
let client: MongoClient;
const created: string[] = [];

const users = {
  ana: { email: `ana.${run}@example.com`, id: "" },
  bruno: { email: `bruno.${run}@example.com`, id: "" },
};

test.beforeAll(async () => {
  client = await new MongoClient(env.MONGODB_URI!, { serverSelectionTimeoutMS: 3000 }).connect();
  const db = client.db(E2E_DB);
  await ensureSchema(db);
  let n = 40000000 + Math.floor(Math.random() * 900000);
  for (const u of Object.values(users)) {
    u.id = (
      await createUser({ db }, { dni: `${n++}C`, nombre: "E2E", email: u.email, role: "usuario" })
    )._id;
    created.push(u.id);
  }
});

test.afterAll(async () => {
  const db = client.db(E2E_DB);
  const cuentas = await db
    .collection("cuenta")
    .find({ usuario_id: { $in: created as never[] } })
    .toArray();
  const ids = cuentas.map((c) => c._id);
  await db.collection("movimiento").deleteMany({ cuenta_id: { $in: ids as never[] } });
  await db.collection("cuenta").deleteMany({ _id: { $in: ids as never[] } });
  await db.collection("magicLinkToken").deleteMany({ usuario_id: { $in: created as never[] } });
  await db.collection("usuario").deleteMany({ _id: { $in: created as never[] } });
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
  ).json()) as {
    messages: { ID: string }[];
  };
  const msg = (await (await fetch(`${base}/api/v1/message/${found.messages[0]!.ID}`)).json()) as {
    Text: string;
  };
  await page.goto(/(http\S+\/api\/auth\/verify\?token=[\w-]+)/.exec(msg.Text)![1]!);
  return page;
}

test("recorrido: abrir cuentas, transferir, ver movimientos, rechazos y cuenta ajena", async ({
  browser,
}) => {
  const ana = await loginAs(browser, users.ana.email);
  const bruno = await loginAs(browser, users.bruno.email);

  // Ana abre dos cuentas desde la UI
  await ana.goto("/cuentas");
  await expect(ana.getByText("Aún no tienes cuentas.")).toBeVisible();
  await ana.getByRole("button", { name: "Abrir una cuenta" }).click();
  await expect(ana.getByRole("table", { name: "Cuentas" })).toBeVisible();
  await ana.getByRole("button", { name: "Abrir una cuenta" }).click();
  await expect(ana.getByRole("row")).toHaveCount(3); // cabecera + 2 cuentas

  // Bruno abre una
  await bruno.goto("/cuentas");
  await bruno.getByRole("button", { name: "Abrir una cuenta" }).click();
  await expect(bruno.getByRole("row")).toHaveCount(2);

  // los fondos entran como en la realidad: depósito iniciado con el servicio y confirmado por un webhook firmado de Stripe
  const db = client.db(E2E_DB);
  const anaCuentas = await db
    .collection("cuenta")
    .find({ usuario_id: users.ana.id as never })
    .sort({ createdAt: 1 })
    .toArray();
  const [a1, a2] = anaCuentas.map((c) => ({
    id: c._id as unknown as string,
    iban: c.iban as string,
  }));
  const b1 = (await db.collection("cuenta").findOne({ usuario_id: users.bruno.id as never }))!;
  const { checkoutUrl } = await startDeposit(
    { client, db },
    fakeGateway(),
    { userId: users.ana.id, role: "usuario" },
    { cuentaId: a1!.id, importeCents: 10000 },
    E2E_URL,
  );
  const evento = signedEvent("checkout.session.completed", checkoutUrl.split("/").pop()!, 10000);
  const abono = await ana.request.post("/api/stripe/webhook", {
    data: evento.payload,
    headers: { "stripe-signature": evento.signature, "content-type": "application/json" },
  });
  expect(abono.status()).toBe(200);

  // transferencia interna desde la UI: 25,50 € a la otra cuenta de Ana
  await ana.goto(`/cuentas/${a1!.id}`);
  await expect(ana.getByText("100,00 €").first()).toBeVisible();
  await ana.getByLabel("IBAN de destino").fill(a2!.iban);
  await ana.getByLabel("Importe (€)").fill("25,50");
  await ana.getByRole("button", { name: "Transferir" }).click();
  await expect(
    ana.getByRole("status").filter({ hasText: "Transferencia realizada." }),
  ).toBeVisible();
  await expect(ana.getByRole("cell", { name: "-25,50 €" })).toBeVisible();
  await expect(ana.getByText("Saldo: 74,50 €")).toBeVisible();

  // saldo insuficiente: mensaje y nada cambia
  await ana.getByLabel("IBAN de destino").fill(a2!.iban);
  await ana.getByLabel("Importe (€)").fill("74,51");
  await ana.getByRole("button", { name: "Transferir" }).click();
  await expect(ana.getByRole("alert").filter({ hasText: "saldo insuficiente" })).toBeVisible();
  await expect(ana.getByText("Saldo: 74,50 €")).toBeVisible();

  // misma cuenta
  await ana.getByLabel("IBAN de destino").fill(a1!.iban);
  await ana.getByLabel("Importe (€)").fill("1");
  await ana.getByRole("button", { name: "Transferir" }).click();
  await expect(ana.getByRole("alert").filter({ hasText: "misma cuenta" })).toBeVisible();

  // importe inválido (se rechaza en el cliente)
  await ana.getByLabel("Importe (€)").fill("abc");
  await ana.getByRole("button", { name: "Transferir" }).click();
  await expect(ana.getByRole("alert").filter({ hasText: "Importe no válido" })).toBeVisible();

  // cerrar una cuenta con saldo: rechazado
  await ana.getByRole("button", { name: "Cerrar esta cuenta" }).click();
  await expect(ana.getByRole("alert").filter({ hasText: "no se puede cerrar" })).toBeVisible();

  // cerrar sesión desde la UI
  await bruno.goto("/cuentas");
  await bruno.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(bruno).toHaveURL(/\/login$/);
  await bruno.goto("/cuentas");
  await expect(bruno).toHaveURL(/\/login$/);
  const brunoAgain = await loginAs(browser, users.bruno.email);

  // Bruno no accede a la cuenta de Ana: ni por la página ni por la API
  const res = await brunoAgain.request.get(`/api/cuentas/${a1!.id}`);
  expect(res.status()).toBe(404);
  await brunoAgain.goto(`/cuentas/${a1!.id}`);
  await expect(brunoAgain.getByText("This page could not be found")).toBeVisible();
  const tr = await brunoAgain.request.post("/api/transferencias", {
    headers: { "Idempotency-Key": randomUUID() },
    data: { origenId: a1!.id, ibanDestino: String(b1.iban), importeCents: 100 },
  });
  expect(tr.status()).toBe(404);
  // la API exige Idempotency-Key
  const sinClave = await ana.request.post("/api/transferencias", {
    data: { origenId: a1!.id, ibanDestino: a2!.iban, importeCents: 100 },
  });
  expect(sinClave.status()).toBe(400);
  expect((await db.collection("cuenta").findOne({ _id: a1!.id as never }))!.saldoCents).toBe(7450);
});
