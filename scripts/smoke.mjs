/**
 * Smoke test contra una URL pública (B.3, pasos 8 y 10).
 *   node scripts/smoke.mjs <url>            (SMOKE_EMAIL opcional: si existe, solicita un enlace mágico)
 * Comprueba: /api/health 200 con Mongo, correo y S3 ok; /login con CSP; y, con SMOKE_EMAIL, que pedir el enlace responde 202.
 * No completa el login: el CI no lee el buzón (ese paso lo valida una persona en B.4 y B.5).
 */
const base = process.argv[2]?.replace(/\/$/, "");
if (!base?.startsWith("https://")) {
  console.error("Uso: node scripts/smoke.mjs https://<url>");
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const timeout = () => AbortSignal.timeout(15_000);

async function health() {
  // La URL puede tardar en propagarse tras el alias o en el primer arranque en frío.
  let last = "sin respuesta";
  for (let i = 1; i <= 12; i++) {
    try {
      const res = await fetch(`${base}/api/health`, { signal: timeout() });
      const body = await res.json().catch(() => ({}));
      if (res.status === 200 && body.ok === true) return;
      last = `HTTP ${res.status} ${JSON.stringify(body.checks ?? body).slice(0, 300)}`;
    } catch (e) {
      last = e.message;
    }
    console.log(`  /api/health intento ${i}/12: ${last}`);
    await sleep(5000);
  }
  throw new Error(`/api/health no está sano: ${last}`);
}

async function login() {
  const res = await fetch(`${base}/login`, { signal: timeout() });
  if (res.status !== 200) throw new Error(`/login devolvió HTTP ${res.status}`);
  if (!res.headers.get("content-security-policy")) throw new Error("/login sin cabecera CSP");
}

async function magicLink(email) {
  const res = await fetch(`${base}/api/auth/magic-link`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email }),
    signal: timeout(),
  });
  if (res.status !== 202) throw new Error(`solicitar el enlace mágico devolvió HTTP ${res.status}`);
}

const steps = [
  ["healthcheck", health],
  ["portada de acceso con CSP", login],
];
if (process.env.SMOKE_EMAIL) {
  steps.push(["solicitud del enlace mágico (202)", () => magicLink(process.env.SMOKE_EMAIL)]);
} else {
  console.log("  (sin SMOKE_EMAIL: no se solicita el enlace mágico)");
}

for (const [name, fn] of steps) {
  await fn();
  console.log(`✔ ${name}`);
}
console.log(`smoke OK en ${base}`);
