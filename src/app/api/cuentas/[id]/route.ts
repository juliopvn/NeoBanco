import { NextResponse, type NextRequest } from "next/server";
import { cuentaDto, movimientoDto } from "@/infrastructure/dto";
import { getAccountDetail } from "@/infrastructure/accounts";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getDb } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("usuario");
    const { id } = await params;
    const q = Object.fromEntries(req.nextUrl.searchParams);
    const d = await getAccountDetail({ db: await getDb() }, user, id, {
      page: q.page,
      size: q.size,
    });
    return NextResponse.json({
      cuenta: cuentaDto(d.cuenta),
      movimientos: d.movimientos.map(movimientoDto),
      page: d.page,
      size: d.size,
      total: d.total,
      pages: d.pages,
    });
  } catch (e) {
    return problem(e);
  }
}
