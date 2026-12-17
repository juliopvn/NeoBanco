import { NextResponse } from "next/server";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { acceptLoan } from "@/infrastructure/loans";
import { getContext } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("usuario");
    const { id } = await params;
    const r = await acceptLoan(
      await getContext(),
      user,
      id,
      req.headers.get("Idempotency-Key") ?? "",
    );
    return NextResponse.json(
      { id: r.loan._id, estado: r.loan.estado, operacionId: r.operacionId, repetida: r.replayed },
      { status: r.replayed ? 200 : 201 },
    );
  } catch (e) {
    return problem(e);
  }
}
