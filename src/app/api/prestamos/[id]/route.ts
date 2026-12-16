import { NextResponse } from "next/server";
import { prestamoDto } from "@/infrastructure/dto";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getLoan } from "@/infrastructure/loans";
import { getContext } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("usuario");
    const { id } = await params;
    const d = await getLoan(await getContext(), user, id);
    return NextResponse.json(prestamoDto(d.loan, d, d.rows));
  } catch (e) {
    return problem(e);
  }
}
