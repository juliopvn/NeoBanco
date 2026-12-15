import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMailer } from "@/infrastructure/mailer";
import { createUser, openAccount } from "@/infrastructure/accounts";
import {
  hashToken,
  loadOwnedAccount,
  requestMagicLink,
  sessionUserFromCookie,
  verifyMagicLink,
} from "@/infrastructure/auth";
import { signSession } from "@/infrastructure/session";
import { DomainError } from "@/domain/errors";
import { collections } from "@/infrastructure/collections";
import { createTestDb, fakeDni, fakeEmail, type TestDb } from "../helpers/db";
import { loadLocalEnv } from "../helpers/envExample";

const env = loadLocalEnv();
const MAILPIT = `http://localhost:${env.MAILPIT_UI_PORT ?? "8025"}`;
const SECRET = "t".repeat(32);
const MIN = 60_000;
const t0 = new Date("2026-12-15T10:00:00Z");
const at = (min: number) => () => new Date(t0.getTime() + min * MIN);

let t: TestDb;
const mailer = createMailer({
  EMAIL_PROVIDER: "smtp",
  EMAIL_FROM: "NeoBanco <no-reply@neobanco.local>",
  SMTP_HOST: env.SMTP_HOST ?? "localhost",
  SMTP_PORT: Number(env.SMTP_PORT ?? 1025),
  RESEND_API_KEY: "",
});
const base = (now = at(0)) => ({
  db: t.db,
  mailer,
  appUrl: "http://localhost:3000",
  ttlMinutes: 15,
  now,
});

async function mailsTo(email: string): Promise<{ ID: string }[]> {
  const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
  return ((await r.json()) as { messages: { ID: string }[] }).messages;
}
async function tokenFromLastMail(email: string): Promise<string> {
  const [last] = await mailsTo(email);
  const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${last!.ID}`)).json()) as {
    Text: string;
  };
  const m = /\/api\/auth\/verify\?token=([\w-]+)/.exec(msg.Text);
  if (!m) throw new Error("el email no contiene el enlace");
  return m[1]!;
}
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "OK";
  } catch (e) {
    return e instanceof DomainError ? e.code : `ERR:${String(e)}`;
  }
};

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

async function newUser(role: "usuario" | "admin" = "usuario") {
  const email = fakeEmail();
  const u = await createUser(t.ctx, { dni: fakeDni(), nombre: "Test", email, role });
  return { u, email };
}

describe("magic link: solicitud (FR-001, FR-002)", () => {
  it("un email existente recibe 1 mensaje en Mailpit con el enlace; en base solo está el hash", async () => {
    const { u, email } = await newUser();
    expect(await requestMagicLink(base(), email)).toEqual({ sent: true });
    expect(await mailsTo(email)).toHaveLength(1);
    const token = await tokenFromLastMail(email);
    const docs = await collections(t.db).magicLinkToken.find({ usuario_id: u._id }).toArray();
    expect(docs).toHaveLength(1);
    expect(docs[0]!.tokenHash).toBe(hashToken(token));
    expect(JSON.stringify(docs[0])).not.toContain(token);
  });

  it("un email inexistente no envía nada ni crea tokens", async () => {
    const ghost = fakeEmail();
    const before = await collections(t.db).magicLinkToken.countDocuments({});
    expect(await requestMagicLink(base(), ghost)).toEqual({ sent: false });
    expect(await mailsTo(ghost)).toHaveLength(0);
    expect(await collections(t.db).magicLinkToken.countDocuments({})).toBe(before);
  });

  it("el email se busca sin distinguir mayúsculas ni espacios", async () => {
    const { email } = await newUser();
    expect((await requestMagicLink(base(), `  ${email.toUpperCase()} `)).sent).toBe(true);
  });

  it("si el envío falla, el token no queda utilizable y el error sube (F-06)", async () => {
    const { u, email } = await newUser();
    const broken = { send: () => Promise.reject(new Error("SMTP caído")) };
    await expect(requestMagicLink({ ...base(), mailer: broken }, email)).rejects.toThrow(
      "SMTP caído",
    );
    expect(await collections(t.db).magicLinkToken.countDocuments({ usuario_id: u._id })).toBe(0);
  });
});

describe("magic link: canje (FR-003, FR-004)", () => {
  it.each([
    [14, "OK"],
    [15, "TOKEN_INVALID"],
    [16, "TOKEN_INVALID"],
  ])("verificado a los %i min → %s", async (min, expected) => {
    const { email } = await newUser();
    await requestMagicLink(base(), email);
    const token = await tokenFromLastMail(email);
    expect(await code(verifyMagicLink({ db: t.db, now: at(min) }, token))).toBe(expected);
  });

  it("un token ya usado se rechaza", async () => {
    const { u, email } = await newUser();
    await requestMagicLink(base(), email);
    const token = await tokenFromLastMail(email);
    expect((await verifyMagicLink({ db: t.db, now: at(1) }, token))._id).toBe(u._id);
    expect(await code(verifyMagicLink({ db: t.db, now: at(2) }, token))).toBe("TOKEN_INVALID");
  });

  it("10 canjes simultáneos del mismo token: solo uno entra", async () => {
    const { email } = await newUser();
    await requestMagicLink(base(), email);
    const token = await tokenFromLastMail(email);
    const r = await Promise.all(
      Array.from({ length: 10 }, () => code(verifyMagicLink({ db: t.db, now: at(1) }, token))),
    );
    expect(r.filter((x) => x === "OK")).toHaveLength(1);
    expect(r.filter((x) => x === "TOKEN_INVALID")).toHaveLength(9);
  });

  it("un token inventado se rechaza", async () => {
    expect(await code(verifyMagicLink({ db: t.db }, "no-existe"))).toBe("TOKEN_INVALID");
  });
});

describe("rate limit (FR-006, NFR-006)", () => {
  it("5 solicitudes pasan, la sexta es RATE_LIMITED y no envía email; a los 15 min vuelve a funcionar", async () => {
    const { email } = await newUser();
    for (let i = 0; i < 5; i++) await requestMagicLink(base(at(i)), email);
    expect(await mailsTo(email)).toHaveLength(5);
    expect(await code(requestMagicLink(base(at(5)), email))).toBe("RATE_LIMITED");
    expect(await mailsTo(email)).toHaveLength(5);
    expect(await code(requestMagicLink(base(at(15)), email))).toBe("OK");
  });

  it("el límite es por usuario: otro email no se ve afectado", async () => {
    const a = await newUser();
    const b = await newUser();
    for (let i = 0; i < 5; i++) await requestMagicLink(base(), a.email);
    expect(await code(requestMagicLink(base(), a.email))).toBe("RATE_LIMITED");
    expect(await code(requestMagicLink(base(), b.email))).toBe("OK");
  });
});

describe("sesión y autorización (FR-005, FR-008, FR-009)", () => {
  it("la cookie válida resuelve al usuario con el rol de la base; caducada o de un usuario borrado, no", async () => {
    const { u } = await newUser("admin");
    const cookie = signSession(u._id, t0, SECRET);
    const ctx = { db: t.db, secret: SECRET };
    expect(await sessionUserFromCookie({ ...ctx, now: at(60) }, cookie)).toEqual({
      userId: u._id,
      role: "admin",
    });
    expect(
      await sessionUserFromCookie(
        { ...ctx, now: () => new Date(t0.getTime() + 7 * 24 * 60 * MIN) },
        cookie,
      ),
    ).toBeNull();
    expect(
      await sessionUserFromCookie({ ...ctx, now: at(1) }, signSession("fantasma", t0, SECRET)),
    ).toBeNull();
    expect(await sessionUserFromCookie({ ...ctx, now: at(1) }, undefined)).toBeNull();
  });

  it("si cambia el rol en la base, la sesión lo refleja (el rol no viaja en la cookie)", async () => {
    const { u } = await newUser("usuario");
    const cookie = signSession(u._id, t0, SECRET);
    await collections(t.db).usuario.updateOne({ _id: u._id }, { $set: { role: "admin" } });
    expect(
      (await sessionUserFromCookie({ db: t.db, secret: SECRET, now: at(1) }, cookie))?.role,
    ).toBe("admin");
  });

  it("Bruno no accede a la cuenta de Ana: NOT_FOUND y no cambia nada", async () => {
    const ana = await newUser();
    const bruno = await newUser();
    const cuenta = await openAccount(t.ctx, ana.u._id);
    const before = await collections(t.db).cuenta.findOne({ _id: cuenta._id });
    expect(
      await code(loadOwnedAccount(t.ctx, { userId: bruno.u._id, role: "usuario" }, cuenta._id)),
    ).toBe("NOT_FOUND");
    expect(
      await code(loadOwnedAccount(t.ctx, { userId: bruno.u._id, role: "usuario" }, "no-existe")),
    ).toBe("NOT_FOUND");
    expect(
      (await loadOwnedAccount(t.ctx, { userId: ana.u._id, role: "usuario" }, cuenta._id))._id,
    ).toBe(cuenta._id);
    expect(await collections(t.db).cuenta.findOne({ _id: cuenta._id })).toEqual(before);
  });
});
