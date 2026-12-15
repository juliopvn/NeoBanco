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
