import type { Db, MongoClient } from "mongodb";
import type Stripe from "stripe";
import { auditCreate, auditUpdate } from "@/domain/audit";
import { assertWritable, type SessionUser } from "@/domain/auth";
import { depositInputSchema, parseOrThrow } from "@/domain/cuentas";
import { DomainError } from "@/domain/errors";
import { newId } from "@/domain/ids";
import { loadOwnedAccount } from "./auth";
import { collections } from "./collections";
import { postOperation } from "./ledger";
import { log } from "./observability/logger";
import { traced } from "./observability/trace";
import type { PaymentGateway } from "./stripe";

type Ctx = { client: MongoClient; db: Db; now?: () => Date };
const nowOf = (ctx: Ctx) => (ctx.now ?? (() => new Date()))();

/**
 * FR-030: crea un depósito pendiente y la sesión de Stripe Checkout. No toca el saldo:
 * el abono solo ocurre en el webhook firmado (FR-031). Se devuelve la URL de pago únicamente
 * cuando el depósito ya está guardado, así que no puede entrar dinero que no podamos reconocer.
 */
export async function startDeposit(
  ctx: Ctx,
  gateway: PaymentGateway,
  user: SessionUser,
  raw: unknown,
  appUrl: string,
): Promise<{ depositoId: string; checkoutUrl: string }> {
  assertWritable(user);
  const input = parseOrThrow(depositInputSchema, raw);
  const cuenta = await loadOwnedAccount(ctx, user, input.cuentaId);
  if (cuenta.estado !== "abierta")
    throw new DomainError("ACCOUNT_CLOSED", "la cuenta está cerrada");

  const depositoId = newId();
  const base = `${appUrl}/cuentas/${cuenta._id}`;
  const session = await gateway.createCheckoutSession({
    depositoId,
    cuentaId: cuenta._id,
    importeCents: input.importeCents,
    successUrl: `${base}?deposito=ok`,
    cancelUrl: `${base}?deposito=cancelado`,
  });
  await collections(ctx.db).depositoStripe.insertOne({
    _id: depositoId,
    ...auditCreate(user.userId, nowOf(ctx)),
    cuenta_id: cuenta._id,
    sessionId: session.id,
    importeCents: input.importeCents,
    estado: "pendiente",
  });
  return { depositoId, checkoutUrl: session.url };
}

export type WebhookOutcome =
  | "abonado"
  | "ya-procesado"
  | "fallido"
  | "ignorado-sin-deposito"
  | "ignorado-impago"
  | "ignorado-tipo";

/**
 * FR-031, FR-032, BR-08. Idempotente: el libro recibe la clave `stripe-deposito:<id>` y el estado solo
 * pasa de `pendiente` a `completado` una vez, así que repetir el evento (o recibir `completed` y
 * `async_payment_succeeded` del mismo pago) abona una sola vez. El libro se escribe primero: si el
 * proceso cae entre el abono y la marca, el reintento de Stripe repite el abono sin efecto y cierra la marca.
 */
export async function handleStripeEvent(ctx: Ctx, event: Stripe.Event): Promise<WebhookOutcome> {
  return traced("stripe.webhook", { "stripe.evento": event.type }, async () => {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        return fulfill(ctx, event.data.object);
      case "checkout.session.async_payment_failed":
        return markFailed(ctx, event.data.object.id, "pago asíncrono fallido");
      case "checkout.session.expired":
        // La sesión caducó sin pagarse (depósito abandonado). Solo cierra los pendientes: nunca toca uno ya abonado.
        return markFailed(ctx, event.data.object.id, "sesión de pago caducada");
      default:
        return "ignorado-tipo";
    }
  });
}

async function markFailed(ctx: Ctx, sessionId: string, reason: string): Promise<WebhookOutcome> {
  await collections(ctx.db).depositoStripe.updateOne(
    { sessionId, estado: "pendiente" },
    { $set: { estado: "fallido", ...auditUpdate("stripe", nowOf(ctx)) } },
  );
  log("warn", "depósito marcado como fallido", { sessionId, reason });
  return "fallido";
}

async function fulfill(ctx: Ctx, session: Stripe.Checkout.Session): Promise<WebhookOutcome> {
  if (session.payment_status === "unpaid") return "ignorado-impago";
  const deposits = collections(ctx.db).depositoStripe;
  const deposito = await deposits.findOne({ sessionId: session.id });
  if (!deposito) {
    log("warn", "webhook de una sesión desconocida", { sessionId: session.id });
    return "ignorado-sin-deposito";
  }
  if (deposito.estado === "completado") return "ya-procesado";
  if (deposito.estado === "fallido") return "fallido";

  if (session.amount_total !== deposito.importeCents || session.currency !== "eur") {
    log("error", "importe o moneda del pago no coinciden con el depósito", {
      sessionId: session.id,
    });
    return markFailed(ctx, session.id, "importe o moneda distintos");
  }

  let movimientoId: string;
  try {
    const posted = await postOperation(ctx, {
      idempotencyKey: `stripe-deposito:${deposito._id}`,
      tipo: "deposito",
      concepto: "Depósito con tarjeta (Stripe)",
      actor: "stripe",
      legs: [{ accountId: deposito.cuenta_id, amountCents: deposito.importeCents }],
    });
    movimientoId = posted.movements[0]!._id;
  } catch (e) {
    if (e instanceof DomainError && (e.code === "ACCOUNT_CLOSED" || e.code === "NOT_FOUND")) {
      // El pago existe en Stripe pero no se puede abonar: queda registrado para tratarlo a mano (sin reembolso automático).
      return markFailed(ctx, session.id, `no se pudo abonar: ${e.code}`);
    }
    throw e; // error transitorio: Stripe reintentará
  }
  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id;
  await deposits.updateOne(
    { _id: deposito._id, estado: "pendiente" },
    {
      $set: {
        estado: "completado",
        movimiento_id: movimientoId,
        ...(paymentIntentId ? { paymentIntentId } : {}),
        ...auditUpdate("stripe", nowOf(ctx)),
      },
    },
  );
  return "abonado";
}
