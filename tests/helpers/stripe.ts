import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import type { CheckoutSessionInput, PaymentGateway } from "@/infrastructure/stripe";

export const WEBHOOK_SECRET = "whsec_test_secret_para_tests_0123456789";

/** Pasarela falsa: no sale a la red. Registra lo que se le pide. */
export function fakeGateway(): PaymentGateway & { calls: CheckoutSessionInput[] } {
  const calls: CheckoutSessionInput[] = [];
  return {
    calls,
    async createCheckoutSession(input) {
      calls.push(input);
      const id = `cs_test_${randomUUID().replaceAll("-", "")}`;
      return { id, url: `https://checkout.stripe.test/c/pay/${id}` };
    },
  };
}

type SessionOverrides = Partial<{
  payment_status: string;
  amount_total: number;
  currency: string;
  payment_intent: string | null;
}>;

/** Cuerpo de un evento de Stripe y su cabecera de firma real (la calcula el propio SDK). */
export function signedEvent(
  type: string,
  sessionId: string,
  amountCents: number,
  o: SessionOverrides = {},
  secret = WEBHOOK_SECRET,
) {
  const payload = JSON.stringify({
    id: `evt_${randomUUID().replaceAll("-", "")}`,
    object: "event",
    api_version: "2026-11-18.endive",
    created: Math.floor(Date.now() / 1000),
    type,
    data: {
      object: {
        id: sessionId,
        object: "checkout.session",
        mode: "payment",
        payment_status: o.payment_status ?? "paid",
        amount_total: o.amount_total ?? amountCents,
        currency: o.currency ?? "eur",
        payment_intent:
          o.payment_intent === undefined
            ? `pi_${randomUUID().replaceAll("-", "")}`
            : o.payment_intent,
      },
    },
  });
  const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret });
  return { payload, signature };
}
