import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { expect, test } from "@playwright/test";
import { createUser } from "../../src/infrastructure/accounts";
import { ensureSchema } from "../../src/infrastructure/schema";
import { E2E_DB, E2E_URL } from "../helpers/e2e";
import { loadLocalEnv } from "../helpers/envExample";

const env = loadLocalEnv();
const email = `e2e.${randomUUID().slice(0, 8)}@example.com`;
let client: MongoClient;
let userId: string;

test.beforeAll(async () => {
  client = await new MongoClient(env.MONGODB_URI!, { serverSelectionTimeoutMS: 3000 }).connect();
  const db = client.db(E2E_DB);
  await ensureSchema(db);
  const dni = `${String(30000000 + Math.floor(Math.random() * 9999999))}E`;
  userId = (await createUser({ db }, { dni, nombre: "E2E", email, role: "usuario" }))._id;
});

test.afterAll(async () => {
  const db = client.db(E2E_DB);
  await db.collection("magicLinkToken").deleteMany({ usuario_id: userId });
  await db.collection("usuario").deleteOne({ _id: userId as never });
  await client.close();
});

async function linkFromMailpit(): Promise<string> {
  const base = `http://localhost:${env.MAILPIT_UI_PORT ?? "8025"}`;
  const found = (await (
    await fetch(`${base}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
  ).json()) as {
    messages: { ID: string }[];
  };
  const msg = (await (await fetch(`${base}/api/v1/message/${found.messages[0]!.ID}`)).json()) as {
    Text: string;
  };
  return /(http\S+\/api\/auth\/verify\?token=[\w-]+)/.exec(msg.Text)![1]!;
}

test("sin sesión: la API responde 401 y las páginas llevan a /login (FR-009)", async ({
  request,
  page,
}) => {
  const api = await request.get("/api/cuentas", { maxRedirects: 0 });
  expect(api.status()).toBe(401);
  expect(await api.json()).toMatchObject({ code: "UNAUTHENTICATED" });
  await page.goto("/panel");
  await expect(page).toHaveURL(/\/login$/);
  expect((await request.post("/api/auth/logout")).status()).toBe(401);
});

test("flujo completo: enlace → sesión → reutilización rechazada → logout", async ({
  page,
  context,
  request,
}) => {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByRole("button", { name: "Enviarme el enlace" }).click();
  // El indicador «Compiling…» de Next en desarrollo también es role="status": se filtra por el texto.
  await expect(page.getByRole("status").filter({ hasText: "recibirás un enlace" })).toBeVisible();

  const link = await linkFromMailpit();
  await page.goto(link);
  await expect(page).toHaveURL(`${E2E_URL}/`);

  const cookie = (await context.cookies()).find((c) => c.name === "nb_session")!;
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });
  // con sesión el proxy deja pasar y la API responde
  expect((await page.request.get("/api/cuentas")).status()).toBe(200);

  // reutilizar el enlace no crea otra sesión
  await request.get(link, { maxRedirects: 0 }).then((r) => expect(r.status()).toBe(303));
  const other = await context.browser()!.newContext();
  const p2 = await other.newPage();
  await p2.goto(link);
  await expect(p2).toHaveURL(/\/login\?error=token_invalid$/);
  await expect(p2.getByText("El enlace no es válido")).toContainText("ya se usó");
  expect((await other.cookies()).some((c) => c.name === "nb_session")).toBe(false);
  await other.close();

  // una cookie manipulada no sirve
  const forged = await request.get("/api/cuentas", {
    headers: { cookie: `nb_session=${cookie.value}x` },
  });
  expect(forged.status()).toBe(401);

  const out = await page.request.post("/api/auth/logout");
  expect(out.status()).toBe(204);
  expect((await context.cookies()).some((c) => c.name === "nb_session")).toBe(false);
  expect((await page.request.get("/api/cuentas")).status()).toBe(401);
});

test("rate limit: la sexta solicitud seguida da 429 (FR-006)", async ({ request }) => {
  const statuses: number[] = [];
  for (let i = 0; i < 6; i++) {
    statuses.push((await request.post("/api/auth/magic-link", { data: { email } })).status());
  }
  // el flujo anterior ya emitió 1 token: 4 más caben y la 5.ª y 6.ª se limitan
  expect(statuses.slice(0, 4)).toEqual([202, 202, 202, 202]);
  expect(statuses.at(-1)).toBe(429);
  expect(
    (await request.post("/api/auth/magic-link", { data: { email: "no-es-email" } })).status(),
  ).toBe(400);
});
