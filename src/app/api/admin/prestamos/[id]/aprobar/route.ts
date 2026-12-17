import { NextResponse } from "next/server";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { approveLoan } from "@/infrastructure/loans";
import { getContext } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireUser("admin");
    const { id } = await params;
    const loan = await approveLoan(await getContext(), admin, id);
    return NextResponse.json({ id: loan._id, estado: loan.estado });
  } catch (e) {
    return problem(e);
  }
}
