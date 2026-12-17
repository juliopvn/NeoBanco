import { NextResponse, type NextRequest } from "next/server";
import { cardMovements } from "@/infrastructure/cards";
import { tarjetaMovimientoDto } from "@/infrastructure/dto";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("usuario");
    const { id } = await params;
    const q = Object.fromEntries(req.nextUrl.searchParams);
    const d = await cardMovements(await getContext(), user, id, { page: q.page, size: q.size });
    return NextResponse.json({
      movimientos: d.movimientos.map(tarjetaMovimientoDto),
      page: d.page,
      size: d.size,
      total: d.total,
      pages: d.pages,
    });
  } catch (e) {
    return problem(e);
  }
}
