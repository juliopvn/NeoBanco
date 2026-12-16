import { afterEach, describe, expect, it, vi } from "vitest";
import { createMailer } from "./mailer";

const base = {
  EMAIL_FROM: "NeoBanco <no-reply@example.com>",
  SMTP_HOST: "localhost",
  SMTP_PORT: 1025,
  RESEND_API_KEY: "re_test_clave",
};
const mail = { to: "ana@example.com", subject: "Tu enlace", text: "Hola" };

afterEach(() => vi.unstubAllGlobals());

describe("adaptador de correo con Resend (NFR-012)", () => {
  it("envía a la API de Resend con la clave, el remitente configurado y un tiempo límite", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);
    await createMailer({ ...base, EMAIL_PROVIDER: "resend" }).send(mail);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_test_clave");
    expect(JSON.parse(init.body as string)).toEqual({
      from: base.EMAIL_FROM,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("si Resend responde con error, el envío falla (no se da por enviado) y el mensaje no lleva la clave", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 422 }));
    const send = createMailer({ ...base, EMAIL_PROVIDER: "resend" }).send(mail);
    await expect(send).rejects.toThrow("Resend respondió 422");
    await expect(send).rejects.not.toThrow(/re_test_clave/);
  });

  it("si la red falla, el envío falla", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    await expect(createMailer({ ...base, EMAIL_PROVIDER: "resend" }).send(mail)).rejects.toThrow(
      "fetch failed",
    );
  });

  it("con el proveedor smtp no se llama a Resend", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const mailer = createMailer({ ...base, EMAIL_PROVIDER: "smtp", SMTP_PORT: 1 }); // puerto cerrado: falla, pero por SMTP
    await expect(mailer.send(mail)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
