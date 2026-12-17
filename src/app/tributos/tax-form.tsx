"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { parseEurosToCents } from "@/domain/money";

export function TaxForm({
  tributos,
  cuentas,
}: {
  tributos: { id: string; label: string }[];
  cuentas: { id: string; iban: string }[];
}) {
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
      return setMsg({ ok: false, text: "Importe no válido. Ejemplo: 80" });
    setBusy(true);
    const res = await fetch("/api/pagos-tributo", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": key.current },
      body: JSON.stringify({
        tributoId: d.get("tributo"),
        cuentaId: d.get("cuenta"),
        referencia: d.get("referencia"),
        importeCents,
      }),
    });
    setBusy(false);
    if (res.ok) {
      key.current = crypto.randomUUID();
      form.reset();
      setMsg({ ok: true, text: "Pago realizado." });
      return router.refresh();
    }
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    setMsg({ ok: false, text: body?.message ?? "No se pudo realizar el pago." });
  }

  if (tributos.length === 0) return <p>No hay tributos en el catálogo.</p>;
  if (cuentas.length === 0) return <p>Abre una cuenta para poder pagar un tributo.</p>;
  return (
    <section aria-labelledby="pagar-tributo">
      <h2 id="pagar-tributo">Pagar un tributo</h2>
      <form onSubmit={onSubmit}>
        <label htmlFor="tributo">Tributo</label>
        <select id="tributo" name="tributo" required>
          {tributos.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
        <label htmlFor="cuenta">Cuenta de cargo</label>
        <select id="cuenta" name="cuenta" required>
          {cuentas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.iban}
            </option>
          ))}
        </select>
        <label htmlFor="referencia">Referencia</label>
        <input id="referencia" name="referencia" required maxLength={50} autoComplete="off" />
        <label htmlFor="importe">Importe (€)</label>
        <input id="importe" name="importe" required inputMode="decimal" autoComplete="off" />
        <button type="submit" disabled={busy}>
          Pagar
        </button>
      </form>
      <p role={msg?.ok ? "status" : "alert"}>{msg?.text}</p>
    </section>
  );
}
