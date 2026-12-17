import { NextResponse } from "next/server";
import { getConfig } from "@/infrastructure/config";
import { handleStripeEvent } from "@/infrastructure/deposits";
import { bindRequestContext, problem } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";
import { verifyWebhook } from "@/infrastructure/stripe";

export const dynamic = "force-dynamic";
// Runtime Node (la verificación de firma usa node:crypto) y duración acotada compatible con Vercel (B.2).
export const runtime = "nodejs";
export const maxDuration = 10;

/** Cuerpo crudo (`req.text()`): la firma se calcula sobre los bytes exactos que envía Stripe. */
export async function POST(req: Request) {
  try {
    await bindRequestContext();
    const raw = await req.text();
    const event = verifyWebhook(
      raw,
      req.headers.get("stripe-signature"),
      getConfig().STRIPE_WEBHOOK_SECRET,
    );
    const outcome = await handleStripeEvent(await getContext(), event);
    return NextResponse.json({ received: true, outcome });
  } catch (e) {
    return problem(e);
  }
}
