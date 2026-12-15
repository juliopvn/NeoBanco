import { NextResponse } from "next/server";
import { cancelCard } from "@/infrastructure/cards";
import { tarjetaDto } from "@/infrastructure/dto";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("usuario");
    const { id } = await params;
    return NextResponse.json(tarjetaDto(await cancelCard(await getContext(), user, id), 0));
  } catch (e) {
    return problem(e);
  }
}
