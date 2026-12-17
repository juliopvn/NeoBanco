import { NextResponse } from "next/server";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { rejectLoan } from "@/infrastructure/loans";
import { getContext } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireUser("admin");
    const { id } = await params;
    const loan = await rejectLoan(
      await getContext(),
      admin,
      id,
      await req.json().catch(() => null),
    );
    return NextResponse.json({
      id: loan._id,
      estado: loan.estado,
      motivoRechazo: loan.motivoRechazo,
    });
  } catch (e) {
    return problem(e);
  }
}
