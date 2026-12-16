import { NextResponse, type NextRequest } from "next/server";
import { listActiveMandates } from "@/infrastructure/admin";
import { mandatoAdminDto } from "@/infrastructure/dto";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const admin = await requireUser("admin");
    const q = Object.fromEntries(req.nextUrl.searchParams);
    const r = await listActiveMandates(await getContext(), admin, { page: q.page, size: q.size });
    return NextResponse.json({
      mandatos: r.items.map((i) => mandatoAdminDto(i.mandato, i.iban)),
      page: r.page,
      size: r.size,
      total: r.total,
      pages: r.pages,
    });
  } catch (e) {
    return problem(e);
  }
}
