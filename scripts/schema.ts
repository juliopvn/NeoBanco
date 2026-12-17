/**
 * Aplica el esquema `$jsonSchema` y los índices únicos (B.2). Idempotente, sin datos.
 *   npm run schema -- --env=local|staging|production
 * El deploy lo ejecuta antes de publicar: los índices únicos protegen la idempotencia del dinero.
 * El entorno pedido debe coincidir con APP_ENV (mismo resguardo que los seeds).
 */
import { randomUUID } from "node:crypto";
import { getConfig } from "../src/infrastructure/config";
import { getContext, getMongoClient } from "../src/infrastructure/mongo";
import { log, runWithOperation } from "../src/infrastructure/observability/logger";
import { ensureSchema } from "../src/infrastructure/schema";

async function main() {
  const envArg = process.argv
    .slice(2)
    .find((a) => a.startsWith("--env="))
    ?.slice("--env=".length);
  const config = getConfig();
  if (!envArg || !["local", "staging", "production"].includes(envArg)) {
    throw new Error("Falta --env=local|staging|production");
  }
  if (envArg !== config.APP_ENV) {
    throw new Error(`--env=${envArg} no coincide con APP_ENV=${config.APP_ENV}: no se hace nada`);
  }
  const { db } = await getContext();
  await runWithOperation(`schema-${envArg}-${randomUUID()}`, async () => {
    await ensureSchema(db);
    log("info", "esquema aplicado", { env: envArg, db: config.MONGODB_DB });
  });
  console.log(`✔ esquema aplicado en ${config.MONGODB_DB} (${envArg})`);
}

main()
  .then(async () => {
    await (await getMongoClient()).close();
  })
  .catch(async (e: unknown) => {
    console.error(`✖ ${(e as Error).message}`);
    process.exitCode = 1;
    try {
      await (await getMongoClient()).close();
    } catch {
      /* sin conexión: nada que cerrar */
    }
  });
