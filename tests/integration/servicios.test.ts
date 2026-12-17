import { beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "@/infrastructure/config";
import { buildReport, realCheckers } from "@/infrastructure/health";
import { getMongoClient } from "@/infrastructure/mongo";
import { loadLocalEnv } from "../helpers/envExample";

// Usa la plantilla local (+ .env.local) y los servicios reales de docker compose (sin mocks).
beforeAll(() => {
  Object.assign(process.env, { ...loadLocalEnv(), AUTH_SECRET: "x".repeat(32) });
});

describe("servicios locales (docker compose)", () => {
  it("Mongo, SMTP y S3 responden", async () => {
    const report = await buildReport(realCheckers(loadConfig()));
    expect(report).toEqual({
      ok: true,
      checks: { mongo: { ok: true }, smtp: { ok: true }, s3: { ok: true } },
    });
  });

  it("si un servicio no responde, el informe lo detecta", async () => {
    const config = { ...loadConfig(), SMTP_PORT: 1 };
    const report = await buildReport(realCheckers(config));
    expect(report.ok).toBe(false);
    expect(report.checks.smtp.ok).toBe(false);
    expect(report.checks.mongo.ok).toBe(true);
  });

  it("Mongo es un replica set y admite transacciones con rollback", async () => {
    const client = await getMongoClient();
    const hello = await client.db("admin").command({ hello: 1 });
    expect(hello.setName).toBe("rs0");
    const probe = client.db("neobanco_test").collection("tx_probe");
    await probe.deleteMany({});
    const session = client.startSession();
    await expect(
      session.withTransaction(async () => {
        await probe.insertOne({ a: 1 }, { session });
        throw new Error("rollback a propósito");
      }),
    ).rejects.toThrow("rollback a propósito");
    await session.endSession();
    expect(await probe.countDocuments({})).toBe(0);
  });
});
