import { NextResponse } from "next/server";
import { tributoDto } from "@/infrastructure/dto";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";
import { listTributos } from "@/infrastructure/tributos";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireUser("usuario");
    return NextResponse.json({
      tributos: (await listTributos(await getContext())).map(tributoDto),
    });
  } catch (e) {
    return problem(e);
  }
}
