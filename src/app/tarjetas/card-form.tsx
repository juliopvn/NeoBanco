"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { parseEurosToCents } from "@/domain/money";

export function CardForm({ cuentas }: { cuentas: { id: string; iban: string }[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = new FormData(form);
    const limiteCents = parseEurosToCents(String(d.get("limite") ?? ""));
    if (limiteCents === null || limiteCents <= 0) return setMsg("Límite no válido. Ejemplo: 500");
    setBusy(true);
    const res = await fetch("/api/tarjetas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cuentaId: d.get("cuenta"), tipo: d.get("tipo"), limiteCents }),
    });
    setBusy(false);
    if (res.ok) {
      form.reset();
      setMsg("");
      return router.refresh();
    }
    setMsg(
      ((await res.json().catch(() => null)) as { message?: string } | null)?.message ?? "Error",
    );
  }

  if (cuentas.length === 0) return <p>Abre una cuenta para poder crear una tarjeta.</p>;
  return (
    <section aria-labelledby="nueva-tarjeta">
      <h2 id="nueva-tarjeta">Nueva tarjeta</h2>
      <form onSubmit={onSubmit}>
        <label htmlFor="cuenta">Cuenta</label>
        <select id="cuenta" name="cuenta" required>
          {cuentas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.iban}
            </option>
          ))}
        </select>
        <label htmlFor="tipo">Tipo</label>
        <select id="tipo" name="tipo" required>
          <option value="debito">Débito (límite diario)</option>
          <option value="credito">Crédito (límite total)</option>
        </select>
        <label htmlFor="limite">Límite (€)</label>
        <input id="limite" name="limite" required inputMode="decimal" autoComplete="off" />
        <button type="submit" disabled={busy}>
          Crear tarjeta
        </button>
      </form>
      <p role="alert">{msg}</p>
    </section>
  );
}
