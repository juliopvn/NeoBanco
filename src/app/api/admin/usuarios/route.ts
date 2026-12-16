import { NextResponse, type NextRequest } from "next/server";
import { listUsers } from "@/infrastructure/admin";
import { usuarioAdminDto } from "@/infrastructure/dto";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const admin = await requireUser("admin");
    const q = Object.fromEntries(req.nextUrl.searchParams);
    const r = await listUsers(await getContext(), admin, { page: q.page, size: q.size });
    return NextResponse.json({
      usuarios: r.items.map((i) => usuarioAdminDto(i.usuario, i.cuentas)),
      page: r.page,
      size: r.size,
      total: r.total,
      pages: r.pages,
    });
  } catch (e) {
    return problem(e);
  }
}
