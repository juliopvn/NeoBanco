import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { trace } from "@opentelemetry/api";
import { logs, SeverityNumber } from "@opentelemetry/api-logs";
import { redact, redactString } from "./redact";

export type Level = "debug" | "info" | "warn" | "error";
const SEVERITY: Record<Level, SeverityNumber> = {
  debug: SeverityNumber.DEBUG,
  info: SeverityNumber.INFO,
  warn: SeverityNumber.WARN,
  error: SeverityNumber.ERROR,
};

type Scope = { requestId?: string; operacionId?: string };
const storage = new AsyncLocalStorage<Scope>();
/** Identificador del proceso: es el `operacionId` de lo que no pertenece a ninguna petición ni operación (arranque, seeds). */
const PROCESS_ID = `proc-${randomUUID()}`;

/** Fija el identificador de la petición actual para todo lo que se ejecute después en esa misma cadena asíncrona. */
export function bindRequest(requestId: string = randomUUID()): string {
  storage.enterWith({ ...storage.getStore(), requestId });
  return requestId;
}

/** Ejecuta `fn` con un `operacionId` propio (por ejemplo, el de una ejecución de seeds). */
export function runWithOperation<T>(operacionId: string, fn: () => Promise<T>): Promise<T> {
  return storage.run({ ...storage.getStore(), operacionId }, fn);
}

export const currentRequestId = () => storage.getStore()?.requestId;

/** NFR-011: todo log lleva `operacionId`: el de la operación de dinero si se conoce, si no el de la petición o el del proceso. */
export function log(level: Level, msg: string, fields: Record<string, unknown> = {}): void {
  const scope = storage.getStore();
  const { operacionId: explicit, ...rest } = fields;
  const operacionId =
    (typeof explicit === "string" && explicit) ||
    scope?.operacionId ||
    scope?.requestId ||
    PROCESS_ID;
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg: redactString(msg),
    operacionId,
    ...(scope?.requestId ? { requestId: scope.requestId } : {}),
    ...(redact(rest) as Record<string, unknown>),
  };
  // Siempre a stdout, en JSON, una línea por evento.
  console.log(JSON.stringify(entry));
  // Si hay telemetría registrada (solo en local, ADR-007) también va a OpenObserve; si no, es un no-op.
  logs.getLogger("neobanco").emit({
    severityNumber: SEVERITY[level],
    severityText: level.toUpperCase(),
    body: entry.msg,
    attributes: { operacionId, ...(redact(rest) as Record<string, string | number | boolean>) },
  });
}

/** Una línea por operación de dinero confirmada (después del commit). Sin DNI, email ni número de tarjeta. */
export function logOperation(op: {
  operacionId: string;
  tipo: string;
  importeCents: number;
  patas: number;
  repetida?: boolean;
}): void {
  trace.getActiveSpan()?.setAttributes({ operacionId: op.operacionId, "operacion.tipo": op.tipo });
  log("info", "operación registrada", op);
}
