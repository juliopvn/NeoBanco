import { NextResponse } from "next/server";
import { movimientoDto } from "@/infrastructure/dto";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";
import { withdraw } from "@/infrastructure/withdrawals";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const user = await requireUser("usuario");
    const r = await withdraw(
      await getContext(),
      user,
      await req.json().catch(() => null),
      req.headers.get("Idempotency-Key") ?? "",
    );
    return NextResponse.json(
      {
        operacionId: r.operacionId,
        repetida: r.replayed,
        movimientos: r.movements.map(movimientoDto),
      },
      { status: r.replayed ? 200 : 201 },
    );
  } catch (e) {
    return problem(e);
  }
}
