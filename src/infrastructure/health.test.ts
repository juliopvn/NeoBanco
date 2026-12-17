import net from "node:net";
import { describe, expect, it } from "vitest";
import { buildReport, mailTarget, tcpCheck } from "./health";

const ok = async () => {};
const boom = (m: string) => async () => {
  throw new Error(m);
};

describe("health", () => {
  it("ok cuando los tres servicios responden", async () => {
    const r = await buildReport({ mongo: ok, smtp: ok, s3: ok });
    expect(r.ok).toBe(true);
  });

  it("un servicio caído lo marca y no oculta a los demás", async () => {
    const r = await buildReport({ mongo: ok, smtp: boom("SMTP caído"), s3: ok });
    expect(r.ok).toBe(false);
    expect(r.checks.smtp).toEqual({ ok: false, error: "SMTP caído" });
    expect(r.checks.mongo.ok).toBe(true);
    expect(r.checks.s3.ok).toBe(true);
  });

  it("tcpCheck falla en un puerto cerrado y pasa en uno abierto", async () => {
    const server = net.createServer().listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    const { port } = server.address() as net.AddressInfo;
    await expect(tcpCheck("127.0.0.1", port)()).resolves.toBeUndefined();
    await new Promise((r) => server.close(r));
    await expect(tcpCheck("127.0.0.1", port)()).rejects.toThrow();
  });

  it("con Resend el correo se comprueba contra la API de Resend y no contra el SMTP ficticio", () => {
    const base = { SMTP_HOST: "localhost", SMTP_PORT: 1025 };
    expect(mailTarget({ ...base, EMAIL_PROVIDER: "smtp" })).toEqual({
      host: "localhost",
      port: 1025,
    });
    expect(mailTarget({ ...base, EMAIL_PROVIDER: "resend" })).toEqual({
      host: "api.resend.com",
      port: 443,
    });
  });
});
