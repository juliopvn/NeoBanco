import { NextResponse } from "next/server";
import { prestamoDto } from "@/infrastructure/dto";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { listLoans, requestLoan } from "@/infrastructure/loans";
import { getContext } from "@/infrastructure/mongo";
import { loanSummary } from "@/domain/prestamos";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser("usuario");
    const items = await listLoans(await getContext(), user);
    return NextResponse.json({ prestamos: items.map((i) => prestamoDto(i.loan, i)) });
  } catch (e) {
    return problem(e);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser("usuario");
    const loan = await requestLoan(await getContext(), user, await req.json().catch(() => null));
    return NextResponse.json(
      prestamoDto(loan, loanSummary(loan.cantidadCents, loan.meses, loan.tipo)),
      { status: 201 },
    );
  } catch (e) {
    return problem(e);
  }
}
