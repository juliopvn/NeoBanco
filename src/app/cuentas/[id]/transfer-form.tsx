"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { parseEurosToCents } from "@/domain/money";

export function TransferForm({ origenId }: { origenId: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // Misma clave mientras no se confirme el envío: un doble clic o un reintento no duplica la transferencia.
  const key = useRef(crypto.randomUUID());

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const importeCents = parseEurosToCents(String(data.get("importe") ?? ""));
    if (importeCents === null || importeCents <= 0) {
      return setMsg({ ok: false, text: "Importe no válido. Ejemplo: 25,50" });
    }
    setBusy(true);
    const res = await fetch("/api/transferencias", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": key.current },
      body: JSON.stringify({ origenId, ibanDestino: String(data.get("iban") ?? ""), importeCents }),
    });
    setBusy(false);
    if (res.ok) {
      key.current = crypto.randomUUID();
      form.reset();
      setMsg({ ok: true, text: "Transferencia realizada." });
      return router.refresh();
    }
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    setMsg({ ok: false, text: body?.message ?? "No se pudo realizar la transferencia." });
  }

  return (
    <section aria-labelledby="transferir">
      <h2 id="transferir">Transferir</h2>
      <form onSubmit={onSubmit}>
        <label htmlFor="iban">IBAN de destino</label>
        <input id="iban" name="iban" required autoComplete="off" />
        <label htmlFor="importe">Importe (€)</label>
        <input id="importe" name="importe" required inputMode="decimal" autoComplete="off" />
        <button type="submit" disabled={busy}>
          Transferir
        </button>
      </form>
      <p role={msg?.ok ? "status" : "alert"}>{msg?.text}</p>
    </section>
  );
}
