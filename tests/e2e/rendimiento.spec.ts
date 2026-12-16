import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { expect, test, type Browser } from "@playwright/test";
import { createUser, openAccount } from "../../src/infrastructure/accounts";
import { postOperation } from "../../src/infrastructure/ledger";
import { ensureSchema } from "../../src/infrastructure/schema";
import { E2E_DB, E2E_PROD, E2E_URL } from "../helpers/e2e";
import { loadLocalEnv } from "../helpers/envExample";

const env = loadLocalEnv();
const run = randomUUID().slice(0, 8);
const email = `rd.${run}@example.com`;
let client: MongoClient;
let userId = "";
let origen = { id: "", iban: "" };
let destino = { id: "", iban: "" };

test.beforeAll(async () => {
  client = await new MongoClient(env.MONGODB_URI!, { serverSelectionTimeoutMS: 3000 }).connect();
  const db = client.db(E2E_DB);
  await ensureSchema(db);
  const dni = 60000000 + Math.floor(Math.random() * 900000);
  userId = (
    await createUser({ db }, { dni: `${dni}E`, nombre: "Rendimiento", email, role: "usuario" })
  )._id;
  const a = await openAccount({ db }, userId);
  const b = await openAccount({ db }, userId);
  origen = { id: a._id, iban: a.iban };
  destino = { id: b._id, iban: b.iban };
  await postOperation(
    { db, client },
    {
      idempotencyKey: `rd:${run}`,
      tipo: "deposito",
      concepto: "Fondos de prueba",
      actor: "e2e",
      legs: [{ accountId: a._id, amountCents: 100_000 }],
    },
  );
});

test.afterAll(async () => {
  const db = client.db(E2E_DB);
  await db
    .collection("movimiento")
    .deleteMany({ cuenta_id: { $in: [origen.id, destino.id] as never[] } });
  await db.collection("cuenta").deleteMany({ usuario_id: userId as never });
  await db.collection("magicLinkToken").deleteMany({ usuario_id: userId as never });
  await db.collection("usuario").deleteMany({ _id: userId as never });
  await client.close();
});

async function login(browser: Browser) {
  const page = await (await browser.newContext({ baseURL: E2E_URL })).newPage();
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByRole("button", { name: "Enviarme el enlace" }).click();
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

const p95 = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.ceil(xs.length * 0.95) - 1]!;

test("NFR-014: las operaciones de dinero responden con p95 ≤ 500 ms en local", async ({
  browser,
}) => {
  const page = await login(browser);
  const req = page.request;
  const N = 50;

  const medir = async (url: string, body: () => object) => {
    // calentamiento: la primera llamada compila la ruta en desarrollo y abre la conexión
    await req.post(url, { data: body(), headers: { "idempotency-key": randomUUID() } });
    const ms: number[] = [];
    for (let i = 0; i < N; i++) {
      const t0 = performance.now();
      const res = await req.post(url, {
        data: body(),
        headers: { "idempotency-key": randomUUID() },
      });
      ms.push(performance.now() - t0);
      expect(res.status(), `${url} #${i}`).toBeLessThan(300);
    }
    return ms;
  };

  const transferencias = await medir("/api/transferencias", () => ({
    origenId: origen.id,
    ibanDestino: destino.iban,
    importeCents: 1,
  }));
  const retiradas = await medir("/api/retiradas", () => ({ cuentaId: origen.id, importeCents: 1 }));

  const resumen = {
    modo: E2E_PROD ? "producción" : "desarrollo",
    transferencias_p95_ms: Math.round(p95(transferencias)),
    retiradas_p95_ms: Math.round(p95(retiradas)),
    muestras: N,
  };
  console.log(JSON.stringify(resumen));
  expect(p95(transferencias), `transferencias ${JSON.stringify(resumen)}`).toBeLessThanOrEqual(500);
  expect(p95(retiradas), `retiradas ${JSON.stringify(resumen)}`).toBeLessThanOrEqual(500);

  // las operaciones medidas fueron reales: cada una dejó su movimiento y el saldo cuadra
  const db = client.db(E2E_DB);
  const [a, b] = await Promise.all([
    db.collection("cuenta").findOne({ _id: origen.id as never }),
    db.collection("cuenta").findOne({ _id: destino.id as never }),
  ]);
  expect(b!.saldoCents).toBe(N + 1); // transferencias de 1 céntimo (con calentamiento)
  expect(a!.saldoCents).toBe(100_000 - (N + 1) - (N + 1)); // menos transferencias y retiradas
});
