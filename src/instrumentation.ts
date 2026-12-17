// Si falta una variable de entorno, el servidor no arranca y dice cuál (NFR-008).
// La telemetría solo se carga si OTEL_ENABLED=true (NFR-010); en staging y producción no se importa nada.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getConfig } = await import("./infrastructure/config");
    const config = getConfig();
    if (config.OTEL_ENABLED) {
      const { registerTelemetry } = await import("./infrastructure/observability/otel");
      registerTelemetry(config);
    }
  }
}
