/**
 * CLI de seeds (A.10, FR-092, FR-093, OPS-003).
 *   npm run seed -- --env=local|staging|production
 *   npm run seed:reset -- --env=local|staging      (bloqueado con APP_ENV=production)
 * El entorno pedido debe coincidir con APP_ENV: así un `.env` de producción no se siembra por error como staging.
 * Ningún email va en el código: el admin sale de ADMIN_EMAIL y los usuarios demo de DEMO_EMAIL_TEMPLATE.
 */
import { randomUUID } from "node:crypto";
import { getConfig } from "../src/infrastructure/config";
import { getContext, getMongoClient } from "../src/infrastructure/mongo";
import { runWithOperation, log } from "../src/infrastructure/observability/logger";
import { ensureSchema } from "../src/infrastructure/schema";
import { resetDatabase, runSeed, SEED_ENVS, type SeedEnv } from "../src/infrastructure/seed";
import { getStorage } from "../src/infrastructure/storage";

async function main() {
  const [command = "seed", ...rest] = process.argv.slice(2);
  const envArg = rest.find((a) => a.startsWith("--env="))?.slice("--env=".length);
  const config = getConfig();

  if (command === "reset") {
    // FR-093: antes de nada, sin tocar la base si es producción.
    if (config.APP_ENV === "production") {
      throw new Error("seed:reset está bloqueado cuando APP_ENV=production: no se ha borrado nada");
    }
  }
  if (!envArg || !(SEED_ENVS as readonly string[]).includes(envArg)) {
    throw new Error(`Falta --env=${SEED_ENVS.join("|")}`);
  }
  if (envArg !== config.APP_ENV) {
    throw new Error(`--env=${envArg} no coincide con APP_ENV=${config.APP_ENV}: no se hace nada`);
  }

  const ctx = await getContext();
  await runWithOperation(`${command}-${envArg}-${randomUUID()}`, async () => {
    if (command === "reset") {
      await resetDatabase(ctx.db, config.APP_ENV);
      return;
    }
    if (command !== "seed") throw new Error(`Comando desconocido: ${command}`);
    await ensureSchema(ctx.db);
    const summary = await runSeed(ctx, getStorage(), {
      env: envArg as SeedEnv,
      adminEmail: config.ADMIN_EMAIL,
      demoEmailTemplate: config.DEMO_EMAIL_TEMPLATE,
    });
    console.log(JSON.stringify({ seed: "ok", ...summary }, null, 2));
  });
}

main()
  .then(async () => {
    await (await getMongoClient()).close();
  })
  .catch(async (e: unknown) => {
    log("error", "seed fallido", { error: (e as Error).message });
    console.error(`✖ ${(e as Error).message}`);
    process.exitCode = 1;
    try {
      await (await getMongoClient()).close();
    } catch {
      /* sin conexión: nada que cerrar */
    }
  });
