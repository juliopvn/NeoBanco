import Stripe from "stripe";
import { DomainError } from "@/domain/errors";
import { ConfigError } from "./config";

export type CheckoutSessionInput = {
  depositoId: string;
  cuentaId: string;
  importeCents: number;
  successUrl: string;
  cancelUrl: string;
};

/** Puerto hacia Stripe: los tests lo sustituyen; el real crea una sesión de Checkout alojada (REG-001). */
export interface PaymentGateway {
  createCheckoutSession(input: CheckoutSessionInput): Promise<{ id: string; url: string }>;
}

const TIMEOUT_MS = 5000; // 06-resilience
// Etiqueta para distinguir este flujo en el Dashboard (API >= 2026-03-25); sufijo de 8 letras aleatorias.
const INTEGRATION_IDENTIFIER = "neobanco-deposito-qkzvmrth";

export function createStripeGateway(secretKey: string): PaymentGateway {
  if (!secretKey) {
    throw new ConfigError(
      "STRIPE_SECRET_KEY no está configurada: los depósitos no están disponibles",
    );
  }
  const stripe = new Stripe(secretKey, { timeout: TIMEOUT_MS, maxNetworkRetries: 1 });
  return {
    async createCheckoutSession(i) {
      const session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: "eur",
                unit_amount: i.importeCents,
                product_data: { name: "Depósito en NeoBanco" },
              },
            },
          ],
          client_reference_id: i.depositoId,
          metadata: { depositoId: i.depositoId, cuentaId: i.cuentaId },
          success_url: i.successUrl,
          cancel_url: i.cancelUrl,
          integration_identifier: INTEGRATION_IDENTIFIER,
        },
        { idempotencyKey: `deposito-${i.depositoId}` },
      );
      if (!session.url) throw new Error("Stripe no devolvió la URL de pago");
      return { id: session.id, url: session.url };
    },
  };
}

/** FR-033: verifica la firma sobre el cuerpo crudo. Firma ausente o inválida: INVALID_SIGNATURE (400). */
export function verifyWebhook(
  rawBody: string,
  signature: string | null,
  secret: string,
): Stripe.Event {
  if (!secret) throw new ConfigError("STRIPE_WEBHOOK_SECRET no está configurada");
  if (!signature) throw new DomainError("INVALID_SIGNATURE", "falta la firma del webhook");
  try {
    return Stripe.webhooks.constructEvent(rawBody, signature, secret);
  } catch {
    throw new DomainError("INVALID_SIGNATURE", "firma del webhook no válida");
  }
}
