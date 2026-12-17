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

  it("fuera de local exige Stripe y telemetría desactivada", () => {
    const env = { ...valid(), APP_ENV: "production" };
    expect(() => loadConfig(env)).toThrow(/STRIPE_SECRET_KEY/);
    expect(() => loadConfig(env)).toThrow(/OTEL_ENABLED/);
    expect(
      loadConfig({
        ...env,
        STRIPE_SECRET_KEY: "sk_test_x",
        STRIPE_WEBHOOK_SECRET: "whsec_x",
        OTEL_ENABLED: "false",
      }).APP_ENV,
    ).toBe("production");
  });

  it("con EMAIL_PROVIDER=resend exige RESEND_API_KEY", () => {
    expect(() => loadConfig({ ...valid(), EMAIL_PROVIDER: "resend" })).toThrow(/RESEND_API_KEY/);
  });
});
