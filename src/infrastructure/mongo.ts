import { MongoClient, type Db } from "mongodb";
import { getConfig } from "./config";

// NFR-009: un único cliente por proceso, reutilizado entre invocaciones (serverless, M0 con pocas conexiones).
const globalForMongo = globalThis as unknown as { __mongoClient?: Promise<MongoClient> };

export function getMongoClient(): Promise<MongoClient> {
  globalForMongo.__mongoClient ??= new MongoClient(getConfig().MONGODB_URI, {
    serverSelectionTimeoutMS: 3000,
  }).connect();
  return globalForMongo.__mongoClient;
}

export async function getDb(): Promise<Db> {
  return (await getMongoClient()).db(getConfig().MONGODB_DB);
}

/** Cliente y base juntos: lo que necesitan los servicios que abren transacciones (libro contable). */
export async function getContext(): Promise<{ client: MongoClient; db: Db }> {
  const client = await getMongoClient();
  return { client, db: client.db(getConfig().MONGODB_DB) };
}
