"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { parseEurosToCents } from "@/domain/money";

type Msg = { ok: boolean; text: string } | null;

async function errorText(res: Response, fallback: string): Promise<string> {
  const body = (await res.json().catch(() => null)) as { message?: string } | null;
  return body?.message ?? fallback;
}

/** FR-030: lleva a Stripe Checkout; el saldo solo cambia cuando llega el webhook firmado (FR-031). */
export function DepositForm({ cuentaId }: { cuentaId: string }) {
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const importeCents = parseEurosToCents(
      String(new FormData(e.currentTarget).get("importe") ?? ""),
    );
    if (importeCents === null || importeCents < 50) {
      return setMsg({ ok: false, text: "Importe no válido. Mínimo 0,50 €. Ejemplo: 50" });
    }
    setBusy(true);
    const res = await fetch("/api/depositos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cuentaId, importeCents }),
    });
    if (res.ok) {
      const { checkoutUrl } = (await res.json()) as { checkoutUrl: string };
      window.location.assign(checkoutUrl);
      return;
    }
    setBusy(false);
    setMsg({ ok: false, text: await errorText(res, "No se pudo iniciar el depósito.") });
  }

  return (
    <section aria-labelledby="depositar">
      <h2 id="depositar">Depositar con tarjeta</h2>
      <form onSubmit={onSubmit}>
        <label htmlFor="importe-deposito">Importe a depositar (€)</label>
        <input
          id="importe-deposito"
          name="importe"
          required
          inputMode="decimal"
          autoComplete="off"
        />
        <button type="submit" disabled={busy}>
          Ir al pago
        </button>
      </form>
      <p role="alert">{msg?.text}</p>
    </section>
  );
}

/** FR-034: retirada con destino simulado. Misma clave mientras no se confirme, para no duplicar. */
export function WithdrawForm({ cuentaId }: { cuentaId: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const key = useRef(crypto.randomUUID());

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const importeCents = parseEurosToCents(String(new FormData(form).get("importe") ?? ""));
    if (importeCents === null || importeCents <= 0) {
      return setMsg({ ok: false, text: "Importe no válido. Ejemplo: 20" });
    }
    setBusy(true);
    const res = await fetch("/api/retiradas", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": key.current },
      body: JSON.stringify({ cuentaId, importeCents }),
    });
    setBusy(false);
    if (res.ok) {
      key.current = crypto.randomUUID();
      form.reset();
      setMsg({ ok: true, text: "Retirada realizada." });
      return router.refresh();
    }
    setMsg({ ok: false, text: await errorText(res, "No se pudo realizar la retirada.") });
  }

  return (
    <section aria-labelledby="retirar">
      <h2 id="retirar">Retirar fondos</h2>
      <form onSubmit={onSubmit}>
        <label htmlFor="importe-retirada">Importe a retirar (€)</label>
        <input
          id="importe-retirada"
          name="importe"
          required
          inputMode="decimal"
          autoComplete="off"
        />
        <button type="submit" disabled={busy}>
          Retirar
        </button>
      </form>
      <p role={msg?.ok ? "status" : "alert"}>{msg?.text}</p>
    </section>
  );
}
