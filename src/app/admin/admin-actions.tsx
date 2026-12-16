"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { parseEurosToCents } from "@/domain/money";

const messageOf = async (res: Response, fallback = "Error") =>
  ((await res.json().catch(() => null)) as { message?: string } | null)?.message ?? fallback;

/** FR-081: empezar una impersonación (solo lectura) y ver las cuentas del usuario. */
export function ImpersonateButton({ id, nombre }: { id: string; nombre: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  async function go() {
    const res = await fetch(`/api/admin/impersonar/${id}`, { method: "POST" });
    if (res.ok) {
      router.push("/cuentas");
      router.refresh();
      return;
    }
    setMsg(await messageOf(res));
  }
  return (
    <>
      <button
        type="button"
        className="btn-secundario"
        onClick={go}
        aria-label={`Impersonar a ${nombre}`}
      >
        Impersonar
      </button>
      <span role="alert">{msg}</span>
    </>
  );
}

/** FR-071: aprobar o rechazar (con motivo) una solicitud pendiente. */
export function LoanDecision({ id, solicitante }: { id: string; solicitante: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function approve() {
    setBusy(true);
    const res = await fetch(`/api/admin/prestamos/${id}/aprobar`, { method: "POST" });
    setBusy(false);
    if (res.ok) return router.refresh();
    setMsg(await messageOf(res));
  }
  async function reject(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const motivo = String(new FormData(e.currentTarget).get("motivo") ?? "");
    setBusy(true);
    const res = await fetch(`/api/admin/prestamos/${id}/rechazar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ motivo }),
    });
    setBusy(false);
    if (res.ok) return router.refresh();
    setMsg(await messageOf(res));
  }
  return (
    <>
      <button
        type="button"
        onClick={approve}
        disabled={busy}
        aria-label={`Aprobar préstamo de ${solicitante}`}
      >
        Aprobar
      </button>
      <form onSubmit={reject}>
        <label htmlFor={`motivo-${id}`}>Motivo del rechazo ({solicitante})</label>
        <input id={`motivo-${id}`} name="motivo" maxLength={200} autoComplete="off" />
        <button type="submit" className="btn-peligro" disabled={busy}>
          Rechazar
        </button>
      </form>
      <span role="alert">{msg}</span>
    </>
  );
}

/** FR-053: emitir un cargo contra un mandato activo. Misma clave mientras no se confirme, para no cobrar dos veces. */
export function ChargeMandateForm({ id, referencia }: { id: string; referencia: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const key = useRef(crypto.randomUUID());
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const importeCents = parseEurosToCents(String(new FormData(form).get("importe") ?? ""));
    if (importeCents === null || importeCents <= 0)
      return setMsg({ ok: false, text: "Importe no válido" });
    setBusy(true);
    const res = await fetch(`/api/admin/mandatos/${id}/cargos`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": key.current },
      body: JSON.stringify({ importeCents }),
    });
    setBusy(false);
    if (res.ok) {
      key.current = crypto.randomUUID();
      form.reset();
      setMsg({ ok: true, text: "Cargo emitido." });
      return router.refresh();
    }
    setMsg({ ok: false, text: await messageOf(res) });
  }
  return (
    <form onSubmit={onSubmit}>
      <label htmlFor={`cargo-${id}`}>Importe del cargo (€) — {referencia}</label>
      <input id={`cargo-${id}`} name="importe" inputMode="decimal" autoComplete="off" required />
      <button type="submit" disabled={busy}>
        Emitir cargo
      </button>
      <span role={msg?.ok ? "status" : "alert"}>{msg?.text}</span>
    </form>
  );
}
