import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bindRequest, log, logOperation, runWithOperation } from "./logger";
import { registerTelemetry } from "./otel";
import { redact, redactString, REDACTED } from "./redact";
import { trace } from "@opentelemetry/api";

describe("redact: nunca DNI, email, número de tarjeta ni tokens (NFR-007, REG-002)", () => {
  it("enmascara DNI, email y números de tarjeta aunque vayan dentro de un texto", () => {
    expect(redactString("DNI 12345678Z de ana@example.com")).toBe("DNI [dni] de [email]");
    for (const pan of [
      "4111111111111111",
      "4111 1111 1111 1111",
      "4111-1111-1111-1111",
      "378282246310005",
    ]) {
      expect(redactString(`pago con ${pan} ok`)).toBe("pago con [tarjeta] ok");
    }
  });

  it("enmascara tokens de 40+ caracteres (magic link, cookie de sesión) pero deja los ids", () => {
    const magic = "q".repeat(20) + "A1_-" + "z".repeat(19); // 43 caracteres, como el token del magic link
    expect(magic).toHaveLength(43);
    expect(redactString(`enlace ?token=${magic}`)).toBe("enlace ?token=[token]");
    const cookie = `${"e".repeat(70)}.${"f".repeat(43)}`;
    expect(redactString(`cookie ${cookie}`)).toBe("cookie [token]");
    // UUID, ids de Stripe e IBAN se conservan: hacen falta para diagnosticar
    for (const keep of [
      "123e4567-e89b-12d3-a456-426614174000",
      "cs_test_a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8s9T0u1V2w3X4y5Z6",
      "pi_3Abc123Def456Ghi789Jkl0123456789",
      "evt_1Abc123Def456Ghi789Jkl0123456789",
      "ES9121000418450200051332",
    ]) {
      expect(redactString(keep)).toBe(keep);
    }
  });

  it("las claves sensibles se tapan sea cual sea el valor, también anidadas y en arrays", () => {
    const out = redact({
      dni: "12345678Z",
      Email: "a@example.com",
      user: { token: "x", tokenHash: "y", "stripe-signature": "t=1,v1=ab", n: 1 },
      list: [{ password: "p", ok: "bien" }],
      authorization: "Bearer abc",
      cookie: "nb_session=…",
      numeroTarjeta: "4111111111111111",
    });
    expect(out).toEqual({
      dni: REDACTED,
      Email: REDACTED,
      user: { token: REDACTED, tokenHash: REDACTED, "stripe-signature": REDACTED, n: 1 },
      list: [{ password: REDACTED, ok: "bien" }],
      authorization: REDACTED,
      cookie: REDACTED,
      numeroTarjeta: REDACTED,
    });
  });

  it("los errores solo dejan nombre y mensaje (sin pila) y el mensaje también se enmascara; los ciclos no cuelgan", () => {
    const e = new Error("fallo con 12345678Z");
    expect(redact({ e })).toEqual({ e: { name: "Error", message: "fallo con [dni]" } });
    const cyc: Record<string, unknown> = { a: 1 };
    cyc.self = cyc;
    expect(JSON.stringify(redact(cyc))).toContain("[…]");
    expect(redact(new Date("2026-12-15T10:00:00Z"))).toBe("2026-12-15T10:00:00.000Z");
    expect(redact(null)).toBeNull();
    expect(redact(5)).toBe(5);
  });
});

describe("logger: JSON a stdout con operacionId siempre (NFR-011)", () => {
  let lines: string[];
  let spy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    lines = [];
    spy = vi.spyOn(console, "log").mockImplementation((s: string) => void lines.push(s));
  });
  afterEach(() => spy.mockRestore());
  const parsed = () => lines.map((l) => JSON.parse(l) as Record<string, unknown>);

  it("cada línea es JSON válido con ts, level, msg y operacionId, incluso fuera de cualquier petición", () => {
    log("info", "arranque");
    log("warn", "otra");
    const [a, b] = parsed();
    expect(a).toMatchObject({ level: "info", msg: "arranque" });
    expect(typeof a!.operacionId).toBe("string");
    expect((a!.operacionId as string).length).toBeGreaterThan(8);
    expect(a!.operacionId).toBe(b!.operacionId); // mismo proceso, mismo id
    expect(new Date(a!.ts as string).toISOString()).toBe(a!.ts);
  });

  it("dentro de una operación usa su id; uno explícito manda sobre el de la petición", async () => {
    await runWithOperation("run-seed-1", async () => {
      log("info", "dentro");
      log("info", "explícito", { operacionId: "op-9" });
    });
    const [a, b] = parsed();
    expect(a!.operacionId).toBe("run-seed-1");
    expect(b!.operacionId).toBe("op-9");
  });

  it("bindRequest añade requestId y es el operacionId de lo que no tenga operación propia", async () => {
    await runWithOperation("x", async () => undefined);
    await new Promise<void>((resolve) => {
      setImmediate(() => {
        bindRequest("req-1");
        log("info", "con petición");
        log("info", "con operación", { operacionId: "op-2" });
        resolve();
      });
    });
    const [a, b] = parsed();
    expect(a).toMatchObject({ requestId: "req-1", operacionId: "req-1" });
    expect(b).toMatchObject({ requestId: "req-1", operacionId: "op-2" });
  });

  it("todo se enmascara: mensaje y campos", () => {
    log("error", "falló el DNI 12345678Z", {
      email: "ana@example.com",
      detalle: "tarjeta 4111 1111 1111 1111",
      ok: 3,
    });
    const [a] = parsed();
    expect(a!.msg).toBe("falló el DNI [dni]");
    expect(a).toMatchObject({ email: REDACTED, detalle: "tarjeta [tarjeta]", ok: 3 });
    expect(lines.join("")).not.toMatch(/12345678Z|ana@example|4111/);
  });

  it("logOperation escribe una línea con la operación y su importe", () => {
    logOperation({ operacionId: "op-1", tipo: "transferencia", importeCents: 2500, patas: 2 });
    expect(parsed()[0]).toMatchObject({
      msg: "operación registrada",
      operacionId: "op-1",
      tipo: "transferencia",
      importeCents: 2500,
      patas: 2,
    });
  });
});

describe("telemetría (NFR-010, ADR-007)", () => {
  it("con OTEL_ENABLED=false no se registra nada y los spans son no-ops", () => {
    expect(registerTelemetry({ OTEL_ENABLED: false, OTEL_SERVICE_NAME: "neobanco" })).toBe(false);
    const span = trace.getTracer("neobanco").startSpan("prueba");
    expect(span.isRecording()).toBe(false);
    span.end();
  });
});
