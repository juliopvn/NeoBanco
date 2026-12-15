"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Props = { mode: "open" } | { mode: "close"; cuentaId: string };

export function AccountActions(props: Props) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    setMsg("");
    const url = props.mode === "open" ? "/api/cuentas" : `/api/cuentas/${props.cuentaId}/cerrar`;
    const res = await fetch(url, { method: "POST" });
    setBusy(false);
    if (res.ok) return router.refresh();
    setMsg(
      ((await res.json().catch(() => null)) as { message?: string } | null)?.message ?? "Error",
    );
  }

  return (
    <section>
      <button type="button" onClick={run} disabled={busy}>
        {props.mode === "open" ? "Abrir una cuenta" : "Cerrar esta cuenta"}
      </button>
      <p role="alert">{msg}</p>
    </section>
  );
}
