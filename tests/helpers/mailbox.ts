import { loadLocalEnv } from "./envExample";

/** Vacía el buzón de Mailpit local (solo correos de pruebas) para que las suites no dependan de lo acumulado. */
export async function clearMailbox(): Promise<void> {
  const port = loadLocalEnv().MAILPIT_UI_PORT ?? "8025";
  try {
    await fetch(`http://localhost:${port}/api/v1/messages`, {
      method: "DELETE",
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Sin Mailpit no hay nada que limpiar; las pruebas que lo necesitan fallarán con su propio mensaje.
  }
}
