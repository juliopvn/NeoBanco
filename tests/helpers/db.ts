import { randomUUID } from "node:crypto";
import { MongoClient, type Db } from "mongodb";
import { ensureSchema } from "@/infrastructure/schema";
import { loadLocalEnv } from "./envExample";

export type TestDb = {
  client: MongoClient;
  db: Db;
  ctx: { client: MongoClient; db: Db };
  close: () => Promise<void>;
};

/** Base de datos aislada por test, con el esquema real (validadores e índices). Requiere Mongo rs0 de docker compose. */
export async function createTestDb(): Promise<TestDb> {
  const uri = loadLocalEnv().MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI no definida");
  const client = await new MongoClient(uri, { serverSelectionTimeoutMS: 3000 }).connect();
  const db = client.db(`neobanco_test_${randomUUID().replaceAll("-", "").slice(0, 12)}`);
  await ensureSchema(db);
  return {
    client,
    db,
    ctx: { client, db },
    close: async () => {
      await db.dropDatabase();
      await client.close();
    },
  };
}

let counter = 0;
/** Único por ejecución: los buzones de Mailpit persisten entre ejecuciones. */
const RUN = randomUUID().slice(0, 8);
/** DNI sintético válido en formato (ficticio, para tests). */
export function fakeDni(): string {
  counter += 1;
  return `${String(10000000 + counter)}A`;
}
export function fakeEmail(): string {
  counter += 1;
  return `usuario${counter}.${RUN}@example.com`;
}
