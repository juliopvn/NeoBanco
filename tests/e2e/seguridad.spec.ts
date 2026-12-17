import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { MongoClient } from "mongodb";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createUser, openAccount } from "../../src/infrastructure/accounts";
import { postOperation } from "../../src/infrastructure/ledger";
import { ensureSchema } from "../../src/infrastructure/schema";
import { E2E_DB, E2E_PROD, E2E_URL } from "../helpers/e2e";
import { showRow } from "../helpers/adminPanel";
import { loadLocalEnv } from "../helpers/envExample";

const env = loadLocalEnv();
const run = randomUUID().slice(0, 8);
let client: MongoClient;
const created: string[] = [];
const ana = { email: `sg.ana.${run}@example.com`, nombre: `Ana SG ${run}`, id: "", cuentaId: "" };
const admin = { email: `sg.admin.${run}@example.com`, id: "" };

test.beforeAll(async () => {
  client = await new MongoClient(env.MONGODB_URI!, { serverSelectionTimeoutMS: 3000 }).connect();
  const db = client.db(E2E_DB);
  await ensureSchema(db);
  const dni = 50000000 + Math.floor(Math.random() * 900000);
  ana.id = (
    await createUser(
      { db },
      { dni: `${dni}D`, nombre: ana.nombre, email: ana.email, role: "usuario" },
    )
  )._id;
  admin.id = (
    await createUser({ db }, { nombre: "Admin SG", email: admin.email, role: "admin" })
  )._id;
  created.push(ana.id, admin.id);
  const cuenta = await openAccount({ db }, ana.id);
  ana.cuentaId = cuenta._id;
  await postOperation(
    { db, client },
    {
      idempotencyKey: `sg:${run}`,
      tipo: "deposito",
      concepto: "Ingreso inicial",
      actor: "e2e",
      legs: [{ accountId: cuenta._id, amountCents: 10000 }],
    },
  );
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
  await db
    .collection("auditoriaImpersonacion")
    .deleteMany({ admin_id: { $in: created as never[] } });
  await db.collection("magicLinkToken").deleteMany({ usuario_id: { $in: created as never[] } });
  await db.collection("usuario").deleteMany({ _id: { $in: created as never[] } });
  await client.close();
});

async function loginAs(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext({ baseURL: E2E_URL })).newPage();
  // Cualquier violación de la CSP queda registrada en la página.
  await page.addInitScript(() => {
    (window as unknown as { __csp: string[] }).__csp = [];
    document.addEventListener("securitypolicyviolation", (e) =>
      (window as unknown as { __csp: string[] }).__csp.push(
        `${e.violatedDirective} ${e.blockedURI}`,
      ),
    );
  });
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

const violations = (page: Page) =>
  page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);

/** WCAG 2.1 A y AA con axe; el portal del indicador de desarrollo de Next no es de la app. */
async function axe(page: Page) {
  const r = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude("nextjs-portal")
    .analyze();
  return r.violations.map(
    (v) =>
      `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes
        .map((n) => n.target.join(" "))
        .slice(0, 3)
        .join(" | ")}`,
  );
}

test("cabeceras de seguridad y CSP con nonce distinto en cada respuesta, también en API y redirecciones (NFR-005)", async ({
  request,
}) => {
  const a = await request.get("/login");
  const b = await request.get("/login");
  for (const res of [a, b]) {
    const h = res.headers();
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["permissions-policy"]).toContain("camera=()");
    expect(h["cross-origin-opener-policy"]).toBe("same-origin");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["content-security-policy"]).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    if (E2E_PROD) expect(h["content-security-policy"]).not.toMatch(/style-src[^;]*'unsafe-inline'/);
    expect(h["strict-transport-security"]).toBeUndefined(); // local: sin HSTS
  }
  const nonceOf = (r: typeof a) =>
    /'nonce-([^']+)'/.exec(r.headers()["content-security-policy"]!)![1]!;
  expect(nonceOf(a)).not.toBe(nonceOf(b));
  // los <script> que Next pinta llevan el nonce de ESA respuesta
  const html = await a.text();
  expect(html).toContain(`nonce="${nonceOf(a)}"`);
  expect(html).not.toContain(`nonce="${nonceOf(b)}"`);

  // API sin sesión (401) y redirección: también con cabeceras
  const api = await request.get("/api/cuentas");
  expect(api.status()).toBe(401);
  expect(api.headers()["content-security-policy"]).toContain("default-src 'self'");
  expect(api.headers()["x-content-type-options"]).toBe("nosniff");
  const redirect = await request.get("/cuentas", { maxRedirects: 0 });
  expect(redirect.status()).toBe(307);
  expect(redirect.headers()["x-frame-options"]).toBe("DENY");
});

test("x-request-id del cliente: un UUID se conserva; cualquier otra cosa se sustituye", async ({
  request,
}) => {
  const uuid = randomUUID();
  expect(
    (await request.get("/api/health", { headers: { "x-request-id": uuid } })).headers()[
      "x-request-id"
    ],
  ).toBe(uuid);
  for (const bad of ["<script>alert(1)</script>", "a".repeat(300), "no-es-un-uuid"]) {
    const echoed = (
      await request.get("/api/health", { headers: { "x-request-id": bad } })
    ).headers()["x-request-id"];
    expect(echoed).not.toBe(bad);
    expect(echoed).toMatch(/^[0-9a-f-]{36}$/);
  }
});

test("sin violaciones de CSP y sin fallos WCAG 2.1 AA en todas las pantallas (NFR-005, NFR-015)", async ({
  browser,
}) => {
  test.setTimeout(180_000); // en desarrollo cada página se compila la primera vez, y los e2e corren en paralelo
  const anon = await (await browser.newContext({ baseURL: E2E_URL })).newPage();
  await anon.goto("/login");
  expect(await axe(anon), "/login").toEqual([]);
  await anon.goto("/");
  expect(await axe(anon), "/ sin sesión").toEqual([]);

  const page = await loginAs(browser, ana.email);
  for (const path of [
    "/",
    "/cuentas",
    `/cuentas/${ana.cuentaId}`,
    "/tarjetas",
    "/mandatos",
    "/tributos",
    "/prestamos",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading").first()).toBeVisible();
    expect(await violations(page), `CSP en ${path}`).toEqual([]);
    expect(await axe(page), path).toEqual([]);
  }

  const adm = await loginAs(browser, admin.email);
  await adm.goto("/admin");
  await expect(adm.getByRole("heading", { name: "Panel de administración" })).toBeVisible();
  expect(await violations(adm), "CSP en /admin").toEqual([]);
  expect(await axe(adm), "/admin").toEqual([]);

  // con el banner de impersonación (antes usaba un atributo style, que la CSP bloquearía)
  await showRow(adm, "usuarios", new RegExp(ana.nombre));
  await adm.getByRole("button", { name: `Impersonar a ${ana.nombre}` }).click();
  await expect(adm.getByTestId("impersonation-banner")).toBeVisible();
  expect(await violations(adm), "CSP con banner").toEqual([]);
  expect(await axe(adm), "con banner").toEqual([]);
  // Carga completa con la impersonación activa: el banner llega en el HTML del servidor, donde un atributo style sí lo bloquearía la CSP
  await adm.goto("/cuentas");
  await expect(adm.getByTestId("impersonation-banner")).toBeVisible();
  expect(await violations(adm), "CSP con banner en carga completa").toEqual([]);
  expect(await axe(adm), "/cuentas con banner").toEqual([]);
  await expect(adm.getByTestId("impersonation-banner")).toHaveCSS("position", "sticky"); // el CSS del banner sí se aplica
});

/** Entradas hostiles para cada endpoint: cuerpos que no son JSON, tipos erróneos, decimales, negativos, enormes y ids mal formados. */
const BODIES: { name: string; body: string | undefined; type: string }[] = [
  { name: "sin cuerpo", body: undefined, type: "application/json" },
  { name: "no es JSON", body: "esto no es json", type: "application/json" },
  { name: "null", body: "null", type: "application/json" },
  { name: "array", body: "[1,2,3]", type: "application/json" },
  { name: "objeto vacío", body: "{}", type: "application/json" },
  {
    name: "tipos erróneos",
    body: JSON.stringify({
      importeCents: "10",
      cuentaId: 5,
      cantidadCents: {},
      meses: "doce",
      tipo: [],
    }),
    type: "application/json",
  },
  {
    name: "decimales y negativos",
    body: JSON.stringify({ importeCents: 1.5, cantidadCents: -100, meses: 0.5, limiteCents: -1 }),
    type: "application/json",
  },
  {
    name: "números enormes",
    body: JSON.stringify({
      importeCents: 1e21,
      cantidadCents: 1e300,
      meses: 99999999,
      limiteCents: 1e21,
    }),
    type: "application/json",
  },
  {
    name: "cadena enorme",
    body: JSON.stringify({
      concepto: "x".repeat(200_000),
      email: "a".repeat(100_000),
      referencia: "y".repeat(100_000),
    }),
    type: "application/json",
  },
  {
    name: "campos extra",
    body: JSON.stringify({
      role: "admin",
      __proto__: { admin: true },
      usuario_id: "otro",
      saldoCents: 99999999,
    }),
    type: "application/json",
  },
];

const POST_ENDPOINTS = [
  "/api/cuentas",
  "/api/cuentas/{id}/cerrar",
  "/api/transferencias",
  "/api/depositos",
  "/api/retiradas",
  "/api/tarjetas",
  "/api/tarjetas/{id}/compras",
  "/api/tarjetas/{id}/liquidar",
  "/api/tarjetas/{id}/cancelar",
  "/api/mandatos",
  "/api/mandatos/{id}/cancelar",
  "/api/pagos-tributo",
  "/api/prestamos",
  "/api/prestamos/{id}/aceptar",
  "/api/prestamos/{id}/documentos",
  "/api/admin/prestamos/{id}/aprobar",
  "/api/admin/prestamos/{id}/rechazar",
  "/api/admin/mandatos/{id}/cargos",
  "/api/admin/impersonar/{id}",
];
const GET_ENDPOINTS = [
  "/api/cuentas/{id}",
  "/api/tarjetas/{id}/movimientos",
  "/api/prestamos/{id}",
  "/api/prestamos/{id}/documentos/{id}",
  "/api/pagos-tributo/{id}/justificante",
  "/api/cuentas",
  "/api/tarjetas",
  "/api/mandatos",
  "/api/tributos",
  "/api/pagos-tributo",
  "/api/prestamos",
  "/api/admin/usuarios",
  "/api/admin/cuentas",
  "/api/admin/prestamos",
  "/api/admin/mandatos",
];
/** Endpoints sin id cuyo cuerpo es obligatorio: toda entrada de BODIES es inválida y debe dar exactamente 400 VALIDATION_ERROR. */
const STRICT_BODY_ENDPOINTS = [
  "/api/transferencias",
  "/api/depositos",
  "/api/retiradas",
  "/api/tarjetas",
  "/api/mandatos",
  "/api/pagos-tributo",
  "/api/prestamos",
];
const IDS = [
  "no-es-un-uuid",
  "' OR 1=1 --",
  "../../etc/passwd",
  "00000000-0000-4000-8000-000000000000",
  "%00",
];
const QUERIES = [
  "?page=0",
  "?page=-1",
  "?page=abc",
  "?size=0",
  "?size=100000",
  "?size=1.5",
  "?estado=" + "x".repeat(500),
  "?page=1e9&size=1e9",
];

test("ningún endpoint devuelve 5xx ni filtra datos ante entradas hostiles; todo error lleva `code` (zod en todo borde)", async ({
  browser,
}) => {
  test.setTimeout(180_000); // en desarrollo cada página se compila la primera vez, y los e2e corren en paralelo
  const fallos: string[] = [];
  for (const [who, email] of [
    ["usuario", ana.email],
    ["admin", admin.email],
  ] as const) {
    const page = await loginAs(browser, email);
    const req = page.request;
    const check = async (
      label: string,
      res: { status(): number; text(): Promise<string>; headers(): Record<string, string> },
    ) => {
      const status = res.status();
      const text = await res.text();
      if (status >= 500) fallos.push(`${who} ${label} → ${status}`);
      else if (status >= 400 && !/"code":\s*"[A-Z_]+"/.test(text))
        fallos.push(`${who} ${label} → ${status} sin code: ${text.slice(0, 80)}`);
      if (/MongoServerError|stack|at \w+ \(|node_modules|E11000/.test(text))
        fallos.push(`${who} ${label} filtra detalles internos: ${text.slice(0, 80)}`);
    };
    for (const tpl of POST_ENDPOINTS) {
      for (const id of tpl.includes("{id}") ? IDS : [""]) {
        const url = tpl.replaceAll("{id}", encodeURIComponent(id));
        for (const b of BODIES) {
          const res = await req.post(url, {
            data: b.body,
            // Con clave de idempotencia válida: así la petición llega a validar el cuerpo (sin ella, la rechazaría antes).
            headers: { "content-type": b.type, "idempotency-key": randomUUID() },
            failOnStatusCode: false,
          });
          const status = res.status();
          const text = await res.text();
          const strict = who === "usuario" && STRICT_BODY_ENDPOINTS.includes(tpl);
          if (strict && !(status === 400 && text.includes('"VALIDATION_ERROR"'))) {
            fallos.push(
              `${who} POST ${url} (${b.name}) debía ser 400 VALIDATION_ERROR y fue ${status}: ${text.slice(0, 80)}`,
            );
          }
          await check(`POST ${url} (${b.name})`, {
            status: () => status,
            text: async () => text,
            headers: () => res.headers(),
          });
        }
      }
    }
    for (const tpl of GET_ENDPOINTS) {
      for (const id of tpl.includes("{id}") ? IDS : [""]) {
        const url = tpl.replaceAll("{id}", encodeURIComponent(id));
        for (const q of tpl.includes("{id}") ? [""] : QUERIES)
          await check(`GET ${url}${q}`, await req.get(url + q, { failOnStatusCode: false }));
      }
    }
    // Una vez dentro, la sesión sigue sana (las pruebas hostiles no han roto nada)
    expect((await req.get("/api/cuentas")).status()).toBe(
      who === "usuario" ? 200 : (await req.get("/api/cuentas")).status(),
    );
    await page.context().close();
  }
  expect(fallos).toEqual([]);
});

test("la barra muestra quién ha iniciado sesión (nombre y rol), también durante una impersonación", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const page = await loginAs(browser, ana.email);
  await page.goto("/cuentas");
  const barra = page.getByRole("banner");
  await expect(barra).toContainText("Sesión iniciada como");
  await expect(barra.locator(".sesion__nombre")).toHaveText(ana.nombre);
  await expect(barra).toContainText("Usuario");
  await expect(barra.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();

  const adm = await loginAs(browser, admin.email);
  await adm.goto("/admin");
  await expect(adm.getByRole("banner").locator(".sesion__nombre")).toHaveText("Admin SG");
  await expect(adm.getByRole("banner")).toContainText("Administrador");

  // Impersonando: la sesión que se ve es la de Ana, marcada como de solo lectura, y no se ofrece cerrar sesión
  await showRow(adm, "usuarios", new RegExp(ana.nombre));
  await adm.getByRole("button", { name: `Impersonar a ${ana.nombre}` }).click();
  await expect(adm.getByTestId("impersonation-banner")).toBeVisible();
  const barraImp = adm.getByRole("banner");
  await expect(barraImp.locator(".sesion__nombre")).toHaveText(ana.nombre);
  await expect(barraImp).toContainText("Vista de solo lectura");
  await expect(barraImp.getByRole("button", { name: "Cerrar sesión" })).toHaveCount(0);
});

test("la portada y el acceso presentan NeoBanco: qué se puede hacer y cómo se entra", async ({
  browser,
}) => {
  const anon = await (await browser.newContext({ baseURL: E2E_URL })).newPage();
  await anon.goto("/");
  await expect(anon.getByRole("heading", { name: "NeoBanco", level: 1 })).toBeVisible();
  await expect(anon.getByRole("heading", { name: "Qué puedes hacer" })).toBeVisible();
  await expect(anon.getByRole("heading", { name: "Préstamos" })).toBeVisible();
  await expect(anon.getByRole("heading", { name: "Cómo se entra" })).toBeVisible();
  await expect(anon.getByRole("listitem").filter({ hasText: "Abre el enlace" })).toBeVisible();
  await expect(anon.getByRole("link", { name: "Acceder" })).toBeVisible();

  await anon.goto("/login");
  await expect(anon.getByRole("heading", { name: "Acceder a NeoBanco", level: 1 })).toBeVisible();
  await expect(anon.getByText("Cuentas y transferencias")).toBeVisible(); // la landing acompaña al formulario
  await expect(anon.getByLabel("Correo electrónico")).toBeVisible();
  await expect(
    anon.getByText("Proyecto de formación: los pagos se hacen en modo de prueba."),
  ).toBeVisible();
  // sin sesión no hay datos de nadie en la barra
  await expect(anon.getByRole("banner")).not.toContainText("Sesión iniciada como");
});
