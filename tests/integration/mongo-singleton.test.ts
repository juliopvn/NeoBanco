import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadLocalEnv } from "../helpers/envExample";

type MongoModule = typeof import("@/infrastructure/mongo");
let mongo: MongoModule;

beforeAll(async () => {
  Object.assign(process.env, loadLocalEnv(), { AUTH_SECRET: "m".repeat(32) });
  mongo = await import("@/infrastructure/mongo");
});
afterAll(async () => {
  await (await mongo.getMongoClient()).close();
  delete (globalThis as { __mongoClient?: unknown }).__mongoClient;
});

describe("cliente Mongo singleton (NFR-009)", () => {
  it("20 llamadas concurrentes y una posterior devuelven el mismo cliente", async () => {
    const clients = await Promise.all(Array.from({ length: 20 }, () => mongo.getMongoClient()));
    expect(new Set(clients).size).toBe(1);
    expect(await mongo.getMongoClient()).toBe(clients[0]);
  });

  it("getDb usa ese mismo cliente y responde", async () => {
    const db = await mongo.getDb();
    expect(db.client).toBe(await mongo.getMongoClient());
    expect((await db.command({ ping: 1 })).ok).toBe(1);
  });
});
