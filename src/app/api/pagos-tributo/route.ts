import { NextResponse } from "next/server";
import { pagoTributoDto } from "@/infrastructure/dto";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";
import { getStorage } from "@/infrastructure/storage";
import { listPayments, payTributo } from "@/infrastructure/tributos";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser("usuario");
    const items = await listPayments(await getContext(), user);
    return NextResponse.json({ pagos: items.map((i) => pagoTributoDto(i.pago, i.iban)) });
  } catch (e) {
    return problem(e);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser("usuario");
    const r = await payTributo(
      await getContext(),
      getStorage(),
      user,
      await req.json().catch(() => null),
      req.headers.get("Idempotency-Key") ?? "",
    );
    return NextResponse.json(
      { ...pagoTributoDto(r.pago, r.iban), repetido: r.replayed },
      { status: r.replayed ? 200 : 201 },
    );
  } catch (e) {
    return problem(e);
  }
}
