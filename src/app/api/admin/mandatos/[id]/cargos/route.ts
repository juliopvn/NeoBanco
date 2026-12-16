import { NextResponse } from "next/server";
import { movimientoDto } from "@/infrastructure/dto";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { chargeMandate } from "@/infrastructure/mandates";
import { getContext } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireUser("admin");
    const { id } = await params;
    const r = await chargeMandate(
      await getContext(),
      admin,
      id,
      await req.json().catch(() => null),
      req.headers.get("Idempotency-Key") ?? "",
    );
    return NextResponse.json(
      { operacionId: r.operacionId, repetida: r.replayed, movimiento: movimientoDto(r.movimiento) },
      { status: r.replayed ? 200 : 201 },
    );
  } catch (e) {
    return problem(e);
  }
}
