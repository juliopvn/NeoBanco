import { NextResponse } from "next/server";
import { z } from "zod";
import { DomainError } from "@/domain/errors";
import { requestMagicLink } from "@/infrastructure/auth";
import { getConfig } from "@/infrastructure/config";
import { bindRequestContext, problem } from "@/infrastructure/http-auth";
import { createMailer } from "@/infrastructure/mailer";
import { getDb } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";
const body = z.object({ email: z.email() });

export async function POST(req: Request) {
  try {
    await bindRequestContext();
    const parsed = body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new DomainError("VALIDATION_ERROR", "email no válido");
    const c = getConfig();
    await requestMagicLink(
      {
        db: await getDb(),
        mailer: createMailer(c),
        appUrl: c.APP_URL,
        ttlMinutes: c.MAGIC_LINK_TTL_MINUTES,
      },
      parsed.data.email,
    );
    // Respuesta idéntica exista o no el email (AC-FR-001-2).
    return NextResponse.json({ ok: true }, { status: 202 });
  } catch (e) {
    return problem(e);
  }
}
