import { NextResponse } from "next/server";
import { startDeposit } from "@/infrastructure/deposits";
import { getConfig } from "@/infrastructure/config";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";
import { createStripeGateway } from "@/infrastructure/stripe";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const user = await requireUser("usuario");
    const c = getConfig();
    const r = await startDeposit(
      await getContext(),
      createStripeGateway(c.STRIPE_SECRET_KEY),
      user,
      await req.json().catch(() => null),
      c.APP_URL,
    );
    return NextResponse.json(r, { status: 201 });
  } catch (e) {
    return problem(e);
  }
}
