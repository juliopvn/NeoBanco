import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { collections, COLLECTIONS } from "@/infrastructure/collections";
import { verifyLedgerInvariant } from "@/infrastructure/invariants";
import {
  resetDatabase,
  runSeed,
  SEED_ENVS,
  TRIBUTOS,
  type SeedConfig,
} from "@/infrastructure/seed";
import { createS3Storage } from "@/infrastructure/storage";
import { createTestDb, type TestDb } from "../helpers/db";
import { loadLocalEnv } from "../helpers/envExample";

const env = loadLocalEnv();
const s3 = createS3Storage({
  S3_ENDPOINT: env.S3_ENDPOINT!,
  S3_REGION: env.S3_REGION!,
  S3_ACCESS_KEY_ID: env.S3_ACCESS_KEY_ID!,
  S3_SECRET_ACCESS_KEY: env.S3_SECRET_ACCESS_KEY!,
  S3_BUCKET: env.S3_BUCKET!,
  S3_FORCE_PATH_STYLE: env.S3_FORCE_PATH_STYLE === "true",
});
const cfg: SeedConfig = {
  env: "local",
  adminEmail: "admin@example.com",
  demoEmailTemplate: "demo+{n}@example.com",
};

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
  vi.spyOn(console, "log").mockImplementation(() => undefined); // el seed escribe logs JSON
});
afterAll(async () => {
  vi.restoreAllMocks();
  await t.close();
});

const counts = async () => {
  const out: Record<string, number> = {};
  for (const name of COLLECTIONS) out[name] = await t.db.collection(name).countDocuments({});
  return out;
};

describe("seeds (FR-007, FR-092, OPS-003)", () => {
  it("crea admin, 4 usuarios demo, cuentas con historial, tarjetas, mandatos, tributos y préstamos en cada estado", async () => {
    const summary = await runSeed(t.ctx, s3, cfg);
    const c = collections(t.db);
    expect(summary).toMatchObject({ usuarios: 5, tributos: TRIBUTOS.length });
    // admin único, con el email recibido y sin DNI
    const admins = await c.usuario.find({ role: "admin" }).toArray();
    expect(admins).toHaveLength(1);
    expect(admins[0]).toMatchObject({ email: "admin@example.com" });
    expect(admins[0]!.dni).toBeUndefined();
    // usuarios demo a partir de la plantilla
    const demos = (await c.usuario.find({ role: "usuario" }).toArray()).map((u) => u.email).sort();
    expect(demos).toEqual([1, 2, 3, 4].map((n) => `demo+${n}@example.com`));
    // préstamos en cada estado
    const estados = new Set((await c.solicitudPrestamo.find({}).toArray()).map((l) => l.estado));
    expect([...estados].sort()).toEqual([
      "aceptado",
      "aprobado",
      "expirado",
      "rechazado",
      "solicitado",
    ]);
    // tarjetas de débito y de crédito con compras, mandato activo y cancelado, cuenta cerrada, justificantes
    expect(new Set((await c.tarjeta.find({}).toArray()).map((x) => x.tipo))).toEqual(
      new Set(["debito", "credito"]),
    );
    expect(await c.tarjetaMovimiento.countDocuments({})).toBeGreaterThan(5);
    expect(new Set((await c.domiciliacion.find({}).toArray()).map((m) => m.estado))).toEqual(
      new Set(["activa", "cancelada"]),
    );
    expect(await c.cuenta.countDocuments({ estado: "cerrada" })).toBe(1);
    expect(await c.pagoTributo.countDocuments({ justificanteKey: { $exists: true } })).toBe(2);
    // historial de movimientos repartido en el tiempo, no todo "hoy"
    const fechas = (await c.movimiento.find({}).toArray()).map((m) => m.fecha.getTime());
    expect(Math.max(...fechas) - Math.min(...fechas)).toBeGreaterThan(30 * 24 * 60 * 60_000);
    // un préstamo adjunto de ejemplo en la solicitud pendiente
    expect(
      (
        await c.solicitudPrestamo
          .find({ estado: "solicitado", documentos: { $exists: true } })
          .toArray()
      ).length,
    ).toBeGreaterThan(0);
  });

  it("todo el dinero salió de los servicios de dominio: saldo == Σ movimientos en todas las cuentas y nunca negativo", async () => {
    expect(await verifyLedgerInvariant(t.db)).toEqual([]);
    for (const cuenta of await collections(t.db).cuenta.find({}).toArray()) {
      expect(cuenta.saldoCents).toBeGreaterThanOrEqual(0);
      if (cuenta.saldoCents > 0)
        expect(
          await collections(t.db).movimiento.countDocuments({ cuenta_id: cuenta._id }),
        ).toBeGreaterThan(0);
    }
  });

  it("ejecutarlo otra vez no duplica nada (idempotente) y mantiene el invariante", async () => {
    const before = await counts();
    const snapshot = JSON.stringify(
      (await collections(t.db).cuenta.find({}).sort({ _id: 1 }).toArray()).map((c) => [
        c._id,
        c.saldoCents,
      ]),
    );
    await runSeed(t.ctx, s3, cfg);
    await runSeed(t.ctx, s3, cfg);
    expect(await counts()).toEqual(before);
    expect(
      JSON.stringify(
        (await collections(t.db).cuenta.find({}).sort({ _id: 1 }).toArray()).map((c) => [
          c._id,
          c.saldoCents,
        ]),
      ),
    ).toBe(snapshot);
    expect(await verifyLedgerInvariant(t.db)).toEqual([]);
    expect(await collections(t.db).usuario.countDocuments({ role: "admin" })).toBe(1);
  });

  it("el email del admin y la plantilla de los demo se toman de la configuración, no del código", async () => {
    const other = await createTestDb();
    try {
      await runSeed(other.ctx, s3, {
        env: "staging",
        adminEmail: "Jefe@Example.com",
        demoEmailTemplate: "demo-{n}@example.com",
      });
      const emails = (await collections(other.db).usuario.find({}).toArray())
        .map((u) => u.email)
        .sort();
      expect(emails).toEqual([
        "demo-1@example.com",
        "demo-2@example.com",
        "demo-3@example.com",
        "demo-4@example.com",
        "jefe@example.com",
      ]);
    } finally {
      await other.close();
    }
  });

  it("los tres entornos existen y producción lleva los mismos datos de demo", async () => {
    expect([...SEED_ENVS]).toEqual(["local", "staging", "production"]);
    const prod = await createTestDb();
    try {
      const s = await runSeed(prod.ctx, s3, { ...cfg, env: "production" });
      expect(s).toMatchObject({ env: "production", usuarios: 5, tributos: TRIBUTOS.length });
    } finally {
      await prod.close();
    }
  });

  it("si ADMIN_EMAIL pertenece a un usuario que no es admin, el seed se niega", async () => {
    const x = await createTestDb();
    try {
      await runSeed(x.ctx, s3, cfg);
      await expect(
        runSeed(x.ctx, s3, { ...cfg, adminEmail: "demo+1@example.com" }),
      ).rejects.toThrow(/no es admin/);
    } finally {
      await x.close();
    }
  });
});

describe("seed:reset (FR-093)", () => {
  it("con APP_ENV=production aborta sin borrar nada", async () => {
    const before = await counts();
    expect(before.usuario).toBeGreaterThan(0);
    await expect(resetDatabase(t.db, "production")).rejects.toThrow(/bloqueado/);
    expect(await counts()).toEqual(before);
  });

  it("en local y staging vacía todas las colecciones; después se puede volver a sembrar", async () => {
    const r = await createTestDb();
    try {
      await runSeed(r.ctx, s3, cfg);
      await resetDatabase(r.db, "local");
      for (const name of COLLECTIONS)
        expect(await r.db.collection(name).countDocuments({}), name).toBe(0);
      await runSeed(r.ctx, s3, cfg);
      expect(await r.db.collection("usuario").countDocuments({})).toBe(5);
      await resetDatabase(r.db, "staging");
      expect(await r.db.collection("usuario").countDocuments({})).toBe(0);
    } finally {
      await r.close();
    }
  });
});

describe("ningún email real en el repositorio (NFR-017, A.10)", () => {
  it("los ficheros versionados solo contienen emails de ejemplo, del dominio local o del remitente del proyecto", () => {
    const files = execFileSync("git", ["ls-files"], { encoding: "utf8" })
      .split("\n")
      .filter((f) => f && f !== "package-lock.json");
    const allowed =
      /@(example\.com|neobanco\.local|mail\.jpavon-tech\.com|github\.com|gitlab\.codecrypto\.academy)$/i;
    const offenders: string[] = [];
    for (const f of files) {
      let text: string;
      try {
        text = readFileSync(f, "utf8");
      } catch {
        continue;
      }
      for (const m of text.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)) {
        const e = m[0];
        if (
          /^@/.test(e) ||
          /\/|\.(ts|tsx|js|json|md)$/.test(e) ||
          /@(types|opentelemetry|vercel|aws-sdk|playwright|next|eslint|mongodb)\b/.test(e)
        )
          continue;
        if (!allowed.test(e)) offenders.push(`${f}: ${e}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
