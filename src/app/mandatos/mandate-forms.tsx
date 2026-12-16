"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const messageOf = async (res: Response) =>
  ((await res.json().catch(() => null)) as { message?: string } | null)?.message ?? "Error";

export function MandateForm({ cuentas }: { cuentas: { id: string; iban: string }[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = new FormData(form);
    setBusy(true);
    const res = await fetch("/api/mandatos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cuentaId: d.get("cuenta"),
        referenciaMandato: d.get("referencia"),
        empresa: d.get("empresa"),
      }),
    });
    setBusy(false);
    if (res.ok) {
      form.reset();
      setMsg("");
      return router.refresh();
    }
    setMsg(await messageOf(res));
  }

  if (cuentas.length === 0) return <p>Abre una cuenta para poder crear un mandato.</p>;
  return (
    <section aria-labelledby="nuevo-mandato">
      <h2 id="nuevo-mandato">Nuevo mandato</h2>
      <form onSubmit={onSubmit}>
        <label htmlFor="cuenta">Cuenta</label>
        <select id="cuenta" name="cuenta" required>
          {cuentas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.iban}
            </option>
          ))}
        </select>
        <label htmlFor="referencia">Referencia del mandato</label>
        <input id="referencia" name="referencia" required maxLength={50} autoComplete="off" />
        <label htmlFor="empresa">Empresa</label>
        <input id="empresa" name="empresa" required maxLength={100} autoComplete="off" />
        <button type="submit" disabled={busy}>
          Crear mandato
        </button>
      </form>
      <p role="alert">{msg}</p>
    </section>
  );
}

export function CancelMandateButton({ id, referencia }: { id: string; referencia: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  async function cancel() {
    const res = await fetch(`/api/mandatos/${id}/cancelar`, { method: "POST" });
    if (res.ok) return router.refresh();
    setMsg(await messageOf(res));
  }
  return (
    <>
      <button
        type="button"
        className="btn-peligro"
        onClick={cancel}
        aria-label={`Cancelar mandato ${referencia}`}
      >
        Cancelar
      </button>
      <span role="alert">{msg}</span>
    </>
  );
}
