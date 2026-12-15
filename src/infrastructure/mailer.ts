import nodemailer from "nodemailer";
import type { Config } from "./config";

/** Abstracción de correo: smtp (Mailpit) en local, resend desplegado (NFR-012). Timeout 5 s (06-resilience). */
export type Mail = { to: string; subject: string; text: string };
export interface Mailer {
  send(mail: Mail): Promise<void>;
}

const TIMEOUT_MS = 5000;

export function createMailer(
  c: Pick<Config, "EMAIL_PROVIDER" | "EMAIL_FROM" | "SMTP_HOST" | "SMTP_PORT" | "RESEND_API_KEY">,
): Mailer {
  if (c.EMAIL_PROVIDER === "resend") {
    return {
      async send(mail) {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${c.RESEND_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: c.EMAIL_FROM,
            to: mail.to,
            subject: mail.subject,
            text: mail.text,
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!res.ok) throw new Error(`Resend respondió ${res.status}`);
      },
    };
  }
  const transport = nodemailer.createTransport({
    host: c.SMTP_HOST,
    port: c.SMTP_PORT,
    secure: false,
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
  return {
    async send(mail) {
      await transport.sendMail({ from: c.EMAIL_FROM, ...mail });
    },
  };
}
