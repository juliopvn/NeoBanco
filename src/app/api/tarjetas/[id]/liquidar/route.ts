import { NextResponse } from "next/server";
import { settleCredit } from "@/infrastructure/cards";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("usuario");
    const { id } = await params;
    const r = await settleCredit(
      await getContext(),
      user,
      id,
      req.headers.get("Idempotency-Key") ?? "",
    );
    return NextResponse.json(
      { operacionId: r.operacionId, importeCents: r.importeCents, repetida: r.replayed },
      { status: r.replayed ? 200 : 201 },
    );
  } catch (e) {
    return problem(e);
  }
}
