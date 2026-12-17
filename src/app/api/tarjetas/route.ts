import { NextResponse } from "next/server";
import { createCard, drawnCredit, listCards } from "@/infrastructure/cards";
import { tarjetaDto } from "@/infrastructure/dto";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser("usuario");
    const items = await listCards(await getContext(), user);
    return NextResponse.json({ tarjetas: items.map((i) => tarjetaDto(i.tarjeta, i.consumoCents)) });
  } catch (e) {
    return problem(e);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser("usuario");
    const ctx = await getContext();
    const card = await createCard(ctx, user, await req.json().catch(() => null));
    return NextResponse.json(
      tarjetaDto(card, card.tipo === "credito" ? await drawnCredit(ctx.db, card._id) : 0),
      {
        status: 201,
      },
    );
  } catch (e) {
    return problem(e);
  }
}
