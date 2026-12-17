import { existsSync, readFileSync } from "node:fs";

/** Lee `.env.example` como lo haría un dotenv: sin comentarios (de línea o en línea) y con comillas resueltas. */
export function parseEnvExample(path = ".env.example"): Record<string, string> {
  const env: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    let value = (m[2] ?? "").trim();
    value = value.startsWith('"')
      ? value.slice(1, value.indexOf('"', 1))
      : value.replace(/(^|\s+)#.*$/, "").trim();
    env[m[1]!] = value;
  }
  return env;
}

/** Plantilla + sobrescrituras locales de `.env.local` (p. ej. otro puerto de Mongo), igual que Next en desarrollo. */
export function loadLocalEnv(): Record<string, string> {
  const local = existsSync(".env.local") ? parseEnvExample(".env.local") : {};
  return { ...parseEnvExample(), ...local };
}
