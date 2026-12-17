import net from "node:net";
import { HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";
import type { Config } from "./config";
import { getMongoClient } from "./mongo";

export type CheckResult = { ok: boolean; error?: string };
export type HealthReport = { ok: boolean; checks: Record<"mongo" | "smtp" | "s3", CheckResult> };
export type Checker = () => Promise<void>;

async function run(check: Checker): Promise<CheckResult> {
  try {
    await check();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Ejecuta los tres comprobadores; ninguno puede romper a los otros (FR-094). */
export async function buildReport(
  checkers: Record<"mongo" | "smtp" | "s3", Checker>,
): Promise<HealthReport> {
  const [mongo, smtp, s3] = await Promise.all([
    run(checkers.mongo),
    run(checkers.smtp),
    run(checkers.s3),
  ]);
  return { ok: mongo.ok && smtp.ok && s3.ok, checks: { mongo, smtp, s3 } };
}

export function tcpCheck(host: string, port: number, timeoutMs = 2000): Checker {
  return () =>
    new Promise<void>((resolve, reject) => {
      const socket = net.connect({ host, port });
      const fail = (err: Error) => {
        socket.destroy();
        reject(err);
      };
      socket.setTimeout(timeoutMs, () => fail(new Error(`timeout conectando a ${host}:${port}`)));
      socket.once("error", fail);
      socket.once("connect", () => {
        socket.end();
        resolve();
      });
    });
}

/** El correo se comprueba según el proveedor: SMTP (Mailpit) en local, alcance de la API de Resend desplegado. */
export function mailTarget(config: Pick<Config, "EMAIL_PROVIDER" | "SMTP_HOST" | "SMTP_PORT">): {
  host: string;
  port: number;
} {
  return config.EMAIL_PROVIDER === "resend"
    ? { host: "api.resend.com", port: 443 }
    : { host: config.SMTP_HOST, port: config.SMTP_PORT };
}

export function realCheckers(config: Config): Record<"mongo" | "smtp" | "s3", Checker> {
  return {
    mongo: async () => {
      const client = await getMongoClient();
      await client.db("admin").command({ ping: 1 });
    },
    smtp: tcpCheck(mailTarget(config).host, mailTarget(config).port),
    s3: async () => {
      const s3 = new S3Client({
        endpoint: config.S3_ENDPOINT,
        region: config.S3_REGION,
        forcePathStyle: config.S3_FORCE_PATH_STYLE,
        credentials: {
          accessKeyId: config.S3_ACCESS_KEY_ID,
          secretAccessKey: config.S3_SECRET_ACCESS_KEY,
        },
        requestHandler: { requestTimeout: 3000, connectionTimeout: 2000 },
      });
      await s3.send(new HeadBucketCommand({ Bucket: config.S3_BUCKET }));
    },
  };
}
