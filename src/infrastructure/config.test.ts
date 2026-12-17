import { describe, expect, it } from "vitest";
import { parseEnvExample } from "../../tests/helpers/envExample";
import { ConfigError, envSchema, loadConfig } from "./config";

const valid = () => ({ ...parseEnvExample(), AUTH_SECRET: "x".repeat(32) });

describe("config", () => {
  it("el esquema zod coincide 1:1 con .env.example", () => {
    expect(Object.keys(parseEnvExample()).sort()).toEqual(Object.keys(envSchema.shape).sort());
  });

  it("acepta la plantilla local con un AUTH_SECRET", () => {
    const c = loadConfig(valid());
    expect(c.APP_ENV).toBe("local");
    expect(c.MAGIC_LINK_TTL_MINUTES).toBe(15);
    expect(c.OTEL_ENABLED).toBe(true);
  });

  it("falla indicando qué variable falta", () => {
    const env: Record<string, string | undefined> = valid();
    delete env.MONGODB_URI;
    expect(() => loadConfig(env)).toThrow(ConfigError);
    expect(() => loadConfig(env)).toThrow(/MONGODB_URI/);
  });

  it("rechaza la plantilla tal cual (AUTH_SECRET vacío)", () => {
    expect(() => loadConfig(parseEnvExample())).toThrow(/AUTH_SECRET/);
  });

  const deployed = (env: "staging" | "production") => ({
    ...valid(),
    APP_ENV: env,
    APP_URL: "https://neobanco.example.com",
    EMAIL_PROVIDER: "resend",
    RESEND_API_KEY: "re_x",
    MONGODB_URI: "mongodb+srv://cluster.example.mongodb.net/",
    MONGODB_DB: env === "production" ? "neobanco_prod" : "neobanco_staging",
    S3_ENDPOINT: "https://acct.r2.cloudflarestorage.com",
    S3_REGION: "auto",
    STRIPE_SECRET_KEY: "rk_test_x",
    STRIPE_WEBHOOK_SECRET: "whsec_x",
    OTEL_ENABLED: "false",
  });

  it("fuera de local exige Stripe y telemetría desactivada", () => {
    const env = { ...valid(), APP_ENV: "production" };
    expect(() => loadConfig(env)).toThrow(/STRIPE_SECRET_KEY/);
    expect(() => loadConfig(env)).toThrow(/OTEL_ENABLED/);
  });

  it("acepta una configuración desplegada completa en staging y producción", () => {
    expect(loadConfig(deployed("staging")).APP_ENV).toBe("staging");
    expect(loadConfig(deployed("production")).APP_ENV).toBe("production");
  });

  it.each([
    ["EMAIL_PROVIDER", "smtp"],
    ["APP_URL", "http://neobanco.example.com"],
    ["MONGODB_URI", "mongodb://localhost:27017/?replicaSet=rs0"],
    ["S3_ENDPOINT", "http://localhost:9000"],
    ["STRIPE_SECRET_KEY", "sk_test_x"],
    ["STRIPE_WEBHOOK_SECRET", "x"],
    ["MONGODB_DB", "neobanco"],
  ])("fuera de local rechaza %s con un valor de local", (clave, valor) => {
    expect(() => loadConfig({ ...deployed("production"), [clave]: valor })).toThrow(
      new RegExp(clave),
    );
  });

  it("no permite la base de otro entorno (staging contra neobanco_prod y al revés)", () => {
    expect(() => loadConfig({ ...deployed("staging"), MONGODB_DB: "neobanco_prod" })).toThrow(
      /neobanco_staging/,
    );
    expect(() => loadConfig({ ...deployed("production"), MONGODB_DB: "neobanco_staging" })).toThrow(
      /neobanco_prod/,
    );
  });

  it("con EMAIL_PROVIDER=resend exige RESEND_API_KEY", () => {
    expect(() => loadConfig({ ...valid(), EMAIL_PROVIDER: "resend" })).toThrow(/RESEND_API_KEY/);
  });
});
