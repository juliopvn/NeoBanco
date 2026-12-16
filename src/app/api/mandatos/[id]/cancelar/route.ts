import { NextResponse } from "next/server";
import { mandatoDto } from "@/infrastructure/dto";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { cancelMandate, listMandates } from "@/infrastructure/mandates";
import { getContext } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("usuario");
    const { id } = await params;
    const ctx = await getContext();
    const m = await cancelMandate(ctx, user, id);
    const iban = (await listMandates(ctx, user)).find((i) => i.mandato._id === m._id)!.iban;
    return NextResponse.json(mandatoDto(m, iban));
  } catch (e) {
    return problem(e);
  }
}
