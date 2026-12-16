import { NextResponse } from "next/server";
import { cancelCard, drawnCredit, spentToday } from "@/infrastructure/cards";
import { tarjetaDto } from "@/infrastructure/dto";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("usuario");
    const { id } = await params;
    const ctx = await getContext();
    const card = await cancelCard(ctx, user, id);
    const consumo =
      card.tipo === "credito"
        ? await drawnCredit(ctx.db, card._id)
        : await spentToday(ctx.db, card._id, new Date());
    return NextResponse.json(tarjetaDto(card, consumo));
  } catch (e) {
    return problem(e);
  }
}
