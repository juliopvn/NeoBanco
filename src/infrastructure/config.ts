import { z } from "zod";

const bool = z.enum(["true", "false"]).transform((v) => v === "true");

/** Esquema de configuración. Debe coincidir 1:1 con `.env.example` (NFR-008, comprobado por test). */
export const envSchema = z
  .object({
    APP_ENV: z.enum(["local", "staging", "production"]),
    APP_URL: z.url(),
    AUTH_SECRET: z.string().min(32, "AUTH_SECRET debe tener al menos 32 caracteres"),
    MAGIC_LINK_TTL_MINUTES: z.coerce.number().int().positive(),
    ADMIN_EMAIL: z.email(),
    DEMO_EMAIL_TEMPLATE: z
      .string()
      .includes("{n}", { error: "DEMO_EMAIL_TEMPLATE debe contener {n}" }),

    MONGODB_URI: z.string().min(1),
    MONGODB_DB: z.string().min(1),

    EMAIL_PROVIDER: z.enum(["smtp", "resend"]),
    EMAIL_FROM: z.string().min(1),
    SMTP_HOST: z.string().min(1),
    SMTP_PORT: z.coerce.number().int().positive(),
    RESEND_API_KEY: z.string(),

    S3_ENDPOINT: z.url(),
    S3_REGION: z.string().min(1),
    S3_ACCESS_KEY_ID: z.string().min(1),
    S3_SECRET_ACCESS_KEY: z.string().min(1),
    S3_BUCKET: z.string().min(1),
    S3_FORCE_PATH_STYLE: bool,

    STRIPE_SECRET_KEY: z.string(),
    STRIPE_WEBHOOK_SECRET: z.string(),
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: z.string(),

    OTEL_ENABLED: bool,
    OTEL_EXPORTER_OTLP_ENDPOINT: z.string().min(1),
    OTEL_EXPORTER_OTLP_HEADERS: z.string(),
    OTEL_SERVICE_NAME: z.string().min(1),
  })
  .superRefine((c, ctx) => {
    const need = (cond: boolean, path: string, msg: string) => {
      if (cond) ctx.addIssue({ code: "custom", path: [path], message: msg });
    };
    need(
      c.EMAIL_PROVIDER === "resend" && !c.RESEND_API_KEY,
      "RESEND_API_KEY",
      "obligatoria con EMAIL_PROVIDER=resend",
    );
    if (c.APP_ENV !== "local") {
      need(!c.STRIPE_SECRET_KEY, "STRIPE_SECRET_KEY", "obligatoria fuera de local");
      need(!c.STRIPE_WEBHOOK_SECRET, "STRIPE_WEBHOOK_SECRET", "obligatoria fuera de local");
      need(c.OTEL_ENABLED, "OTEL_ENABLED", "debe ser false fuera de local (ADR-007)");
      // B.2: lo desplegado usa los servicios reales; un valor de local aquí es un error de configuración.
      need(c.EMAIL_PROVIDER !== "resend", "EMAIL_PROVIDER", "debe ser resend fuera de local");
      need(!c.APP_URL.startsWith("https://"), "APP_URL", "debe ser https fuera de local");
      need(
        !c.MONGODB_URI.startsWith("mongodb+srv://"),
        "MONGODB_URI",
        "debe ser una URI mongodb+srv:// (Atlas) fuera de local",
      );
      need(!c.S3_ENDPOINT.startsWith("https://"), "S3_ENDPOINT", "debe ser https fuera de local");
      need(
        !c.STRIPE_SECRET_KEY.startsWith("rk_"),
        "STRIPE_SECRET_KEY",
        "debe ser una clave restringida rk_ fuera de local",
      );
      need(
        !c.STRIPE_WEBHOOK_SECRET.startsWith("whsec_"),
        "STRIPE_WEBHOOK_SECRET",
        "debe empezar por whsec_",
      );
      const db = c.APP_ENV === "production" ? "neobanco_prod" : "neobanco_staging";
      need(c.MONGODB_DB !== db, "MONGODB_DB", `con APP_ENV=${c.APP_ENV} debe ser ${db}`);
    }
  });

export type Config = z.infer<typeof envSchema>;

export class ConfigError extends Error {}

/** Valida el entorno; si falta o es inválida una variable, el error dice cuál (NFR-008). */
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const detail = result.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new ConfigError(`Configuración inválida:\n${detail}`);
  }
  return result.data;
}

let cached: Config | undefined;
export function getConfig(): Config {
  cached ??= loadConfig();
  return cached;
}
