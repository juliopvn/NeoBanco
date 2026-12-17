import { SpanStatusCode, trace, type Attributes, type Span } from "@opentelemetry/api";

const tracer = () => trace.getTracer("neobanco");

/**
 * Ejecuta `fn` dentro de un span. Sin telemetría registrada (staging y producción, ADR-007) el API de OpenTelemetry
 * es un no-op, así que esto no cuesta nada ni exporta nada. Los atributos no deben contener datos sensibles.
 */
export async function traced<T>(
  name: string,
  attributes: Attributes,
  fn: (span: Span) => Promise<T>,
): Promise<T> {
  return tracer().startActiveSpan(name, { attributes }, async (span) => {
    try {
      return await fn(span);
    } catch (e) {
      span.setStatus({ code: SpanStatusCode.ERROR, message: (e as Error).name });
      throw e;
    } finally {
      span.end();
    }
  });
}
