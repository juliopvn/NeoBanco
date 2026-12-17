import { NextResponse } from "next/server";
import { cuentaDto } from "@/infrastructure/dto";
import { closeAccount } from "@/infrastructure/accounts";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getDb } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("usuario");
    const { id } = await params;
    return NextResponse.json(cuentaDto(await closeAccount({ db: await getDb() }, user, id)));
  } catch (e) {
    return problem(e);
  }
}
