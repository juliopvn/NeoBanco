import { NextResponse, type NextRequest } from "next/server";
import { listLoansByState } from "@/infrastructure/admin";
import { prestamoAdminDto } from "@/infrastructure/dto";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

/** `?estado=solicitado` (por defecto) u otro estado de préstamo. */
export async function GET(req: NextRequest) {
  try {
    const admin = await requireUser("admin");
    const q = Object.fromEntries(req.nextUrl.searchParams);
    const r = await listLoansByState(await getContext(), admin, q.estado, {
      page: q.page,
      size: q.size,
    });
    return NextResponse.json({
      prestamos: r.items.map((i) => prestamoAdminDto(i.loan, i.solicitante)),
      page: r.page,
      size: r.size,
      total: r.total,
      pages: r.pages,
    });
  } catch (e) {
    return problem(e);
  }
}
