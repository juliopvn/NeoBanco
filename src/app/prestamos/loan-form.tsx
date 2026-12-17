"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { parseEurosToCents } from "@/domain/money";

export function LoanForm({
  cuentas,
  maxMeses,
  maxEuros,
}: {
  cuentas: { id: string; iban: string }[];
  maxMeses: number;
  maxEuros: string;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = new FormData(form);
    const cantidadCents = parseEurosToCents(String(d.get("cantidad") ?? ""));
    if (cantidadCents === null || cantidadCents <= 0)
      return setMsg("Cantidad no válida. Ejemplo: 5000");
    setBusy(true);
    const res = await fetch("/api/prestamos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cuentaId: d.get("cuenta"),
        cantidadCents,
        meses: Number(d.get("meses")),
        tipo: d.get("tipo"),
      }),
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

  if (cuentas.length === 0) return <p>Abre una cuenta para poder solicitar un préstamo.</p>;
  return (
    <section aria-labelledby="nuevo-prestamo">
      <h2 id="nuevo-prestamo">Solicitar un préstamo</h2>
      <form onSubmit={onSubmit}>
        <label htmlFor="tipo">Tipo</label>
        <select id="tipo" name="tipo" required>
          <option value="personal">Personal (TIN 8 %)</option>
          <option value="coche">Coche (TIN 6 %)</option>
          <option value="hipoteca">Hipoteca simplificada (TIN 3 %)</option>
        </select>
        <label htmlFor="cantidad">Cantidad (€, máximo {maxEuros})</label>
        <input id="cantidad" name="cantidad" required inputMode="decimal" autoComplete="off" />
        <label htmlFor="meses">Meses (1–{maxMeses})</label>
        <input id="meses" name="meses" type="number" min={1} max={maxMeses} step={1} required />
        <label htmlFor="cuenta">Cuenta destino</label>
        <select id="cuenta" name="cuenta" required>
          {cuentas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.iban}
            </option>
          ))}
        </select>
        <button type="submit" disabled={busy}>
          Solicitar
        </button>
      </form>
      <p role="alert">{msg}</p>
    </section>
  );
}
