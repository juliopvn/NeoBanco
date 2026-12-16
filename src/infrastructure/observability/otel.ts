import { BatchLogRecordProcessor } from "@opentelemetry/sdk-logs";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { registerOTel } from "@vercel/otel";
import type { Config } from "../config";

/** NFR-010, ADR-007: telemetría OTel→OpenObserve solo si `OTEL_ENABLED=true` (local). Devuelve si la registró. */
export function registerTelemetry(c: Pick<Config, "OTEL_ENABLED" | "OTEL_SERVICE_NAME">): boolean {
  if (!c.OTEL_ENABLED) return false;
  // El exportador de trazas toma OTEL_EXPORTER_OTLP_ENDPOINT y OTEL_EXPORTER_OTLP_HEADERS del entorno.
  registerOTel({
    serviceName: c.OTEL_SERVICE_NAME,
    logRecordProcessors: [new BatchLogRecordProcessor({ exporter: new OTLPLogExporter() })],
  });
  return true;
}
