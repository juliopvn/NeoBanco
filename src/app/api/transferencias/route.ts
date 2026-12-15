import { NextResponse } from "next/server";
import { movimientoDto } from "@/infrastructure/dto";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";
import { transfer } from "@/infrastructure/transfers";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const user = await requireUser("usuario");
    const body = await req.json().catch(() => null);
    const r = await transfer(
      await getContext(),
      user,
      body,
      req.headers.get("Idempotency-Key") ?? "",
    );
    return NextResponse.json(
      {
        operacionId: r.operacionId,
        tipo: r.kind,
        repetida: r.replayed,
        movimientos: r.movements.map(movimientoDto),
      },
      { status: r.replayed ? 200 : 201 },
    );
  } catch (e) {
    return problem(e);
  }
}
