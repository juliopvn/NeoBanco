// Si falta una variable de entorno, el servidor no arranca y dice cuál (NFR-008).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getConfig } = await import("./infrastructure/config");
    getConfig();
  }
}
