import { NextResponse } from "next/server";
import { mandatoDto } from "@/infrastructure/dto";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { createMandate, listMandates } from "@/infrastructure/mandates";
import { getContext } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser("usuario");
    const items = await listMandates(await getContext(), user);
    return NextResponse.json({ mandatos: items.map((i) => mandatoDto(i.mandato, i.iban)) });
  } catch (e) {
    return problem(e);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser("usuario");
    const ctx = await getContext();
    const m = await createMandate(ctx, user, await req.json().catch(() => null));
    const iban = (await listMandates(ctx, user)).find((i) => i.mandato._id === m._id)!.iban;
    return NextResponse.json(mandatoDto(m, iban), { status: 201 });
  } catch (e) {
    return problem(e);
  }
}
