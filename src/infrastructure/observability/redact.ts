/**
 * Enmascarado de datos sensibles para logs y trazas (NFR-007, REG-002): DNI, email, números de tarjeta y tokens.
 * Se aplica a todo lo que sale por el logger, tanto a las claves como a los textos.
 */
export const REDACTED = "[REDACTED]";

/** Claves cuyo valor nunca se escribe, sea cual sea su contenido. */
const SENSITIVE_KEYS = new Set([
  "dni",
  "email",
  "correo",
  "token",
  "tokenhash",
  "authorization",
  "cookie",
  "setcookie",
  "password",
  "secret",
  "apikey",
  "numerotarjeta",
  "cardnumber",
  "pan",
  "stripesignature",
]);

const normalizeKey = (k: string) => k.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Contenido que parece un dato sensible aunque venga en un texto libre. */
export function redactString(s: string): string {
  return (
    s
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]")
      .replace(/\b\d{8}[A-Za-z]\b/g, "[dni]")
      // 13–19 dígitos, con o sin espacios o guiones (número de tarjeta). Un IBAN (con letras) no encaja.
      .replace(/(?<![\w-])(?:\d[ -]?){13,19}(?![\w-])/g, "[tarjeta]")
      // tokens y cookies: 40+ caracteres base64url, salvo identificadores de Stripe (cs_, pi_, evt_) y UUID
      .replace(
        /(?<![\w-])(?!(?:cs|pi|evt)_)[A-Za-z0-9_-]{40,}(?:\.[A-Za-z0-9_-]{20,})?(?![\w-])/g,
        "[token]",
      )
  );
}

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[…]";
  if (typeof value === "string") return redactString(value);
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) return { name: value.name, message: redactString(value.message) };
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = SENSITIVE_KEYS.has(normalizeKey(k)) ? REDACTED : redact(v, depth + 1);
  }
  return out;
}
