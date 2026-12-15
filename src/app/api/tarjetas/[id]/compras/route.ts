import { NextResponse } from "next/server";
import { purchase } from "@/infrastructure/cards";
import { movimientoDto, tarjetaMovimientoDto } from "@/infrastructure/dto";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("usuario");
    const { id } = await params;
    const r = await purchase(
      await getContext(),
      user,
      id,
      await req.json().catch(() => null),
      req.headers.get("Idempotency-Key") ?? "",
    );
    return NextResponse.json(
      {
        compra: tarjetaMovimientoDto(r.movimiento),
        movimientoCuenta: r.cuentaMovimiento ? movimientoDto(r.cuentaMovimiento) : null,
        repetida: r.replayed,
      },
      { status: r.replayed ? 200 : 201 },
    );
  } catch (e) {
    return problem(e);
  }
}
