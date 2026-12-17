import { NextResponse } from "next/server";
import { cuentaDto } from "@/infrastructure/dto";
import { assertWritable } from "@/domain/auth";
import { listAccounts, openAccount } from "@/infrastructure/accounts";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getDb } from "@/infrastructure/mongo";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser("usuario");
    const cuentas = await listAccounts({ db: await getDb() }, user);
    return NextResponse.json({ cuentas: cuentas.map(cuentaDto) });
  } catch (e) {
    return problem(e);
  }
}

export async function POST() {
  try {
    const user = await requireUser("usuario");
    assertWritable(user);
    const cuenta = await openAccount({ db: await getDb() }, user.userId);
    return NextResponse.json(cuentaDto(cuenta), { status: 201 });
  } catch (e) {
    return problem(e);
  }
}
