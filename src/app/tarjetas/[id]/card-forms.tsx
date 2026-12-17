"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { formatCents, parseEurosToCents } from "@/domain/money";

const messageOf = async (res: Response, fallback: string) =>
  ((await res.json().catch(() => null)) as { message?: string } | null)?.message ?? fallback;

/** FR-043: simulador de compra. Misma clave mientras no se confirme, para que un doble clic no duplique. */
export function PurchaseForm({ tarjetaId }: { tarjetaId: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const key = useRef(crypto.randomUUID());

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = new FormData(form);
    const importeCents = parseEurosToCents(String(d.get("importe") ?? ""));
    if (importeCents === null || importeCents <= 0)
      return setMsg({ ok: false, text: "Importe no válido. Ejemplo: 15" });
    setBusy(true);
    const res = await fetch(`/api/tarjetas/${tarjetaId}/compras`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": key.current },
      body: JSON.stringify({ concepto: String(d.get("concepto") ?? ""), importeCents }),
    });
    setBusy(false);
    if (res.ok) {
      key.current = crypto.randomUUID();
      form.reset();
      setMsg({ ok: true, text: "Compra realizada." });
      return router.refresh();
    }
    setMsg({ ok: false, text: await messageOf(res, "No se pudo realizar la compra.") });
  }

  return (
    <section aria-labelledby="comprar">
      <h2 id="comprar">Simular una compra</h2>
      <form onSubmit={onSubmit}>
        <label htmlFor="concepto">Comercio</label>
        <input id="concepto" name="concepto" required maxLength={100} autoComplete="off" />
        <label htmlFor="importe-compra">Importe (€)</label>
        <input id="importe-compra" name="importe" required inputMode="decimal" autoComplete="off" />
        <button type="submit" disabled={busy}>
          Pagar
        </button>
      </form>
      <p role={msg?.ok ? "status" : "alert"}>{msg?.text}</p>
    </section>
  );
}

/** FR-046: liquidar el crédito dispuesto (acción explícita); y cancelar la tarjeta (v0.7). */
export function CardActions({
  tarjetaId,
  credito,
  dispuestoCents,
}: {
  tarjetaId: string;
  credito: boolean;
  dispuestoCents: number;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const key = useRef(crypto.randomUUID());

  async function liquidar() {
    setBusy(true);
    const res = await fetch(`/api/tarjetas/${tarjetaId}/liquidar`, {
      method: "POST",
      headers: { "Idempotency-Key": key.current },
    });
    setBusy(false);
    if (res.ok) {
      key.current = crypto.randomUUID();
      const r = (await res.json()) as { importeCents: number };
      setMsg({
        ok: true,
        text: `Liquidado: ${formatCents(r.importeCents)} cargados en tu cuenta.`,
      });
      return router.refresh();
    }
    setMsg({ ok: false, text: await messageOf(res, "No se pudo liquidar.") });
  }
  async function cancelar() {
    setBusy(true);
    const res = await fetch(`/api/tarjetas/${tarjetaId}/cancelar`, { method: "POST" });
    setBusy(false);
    if (res.ok) return router.refresh();
    setMsg({ ok: false, text: await messageOf(res, "No se pudo cancelar.") });
  }

  return (
    <section aria-labelledby="acciones-tarjeta">
      <h2 id="acciones-tarjeta">Acciones de la tarjeta</h2>
      {credito && (
        <button type="button" onClick={liquidar} disabled={busy || dispuestoCents === 0}>
          Liquidar crédito dispuesto
        </button>
      )}
      <button type="button" className="btn-peligro" onClick={cancelar} disabled={busy}>
        Cancelar tarjeta
      </button>
      <p role={msg?.ok ? "status" : "alert"}>{msg?.text}</p>
    </section>
  );
}
