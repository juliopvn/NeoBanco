"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function ExitImpersonation() {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  async function exit() {
    const res = await fetch("/api/admin/impersonar/salir", { method: "POST" });
    if (res.ok) {
      router.push("/admin");
      router.refresh();
      return;
    }
    setMsg(
      ((await res.json().catch(() => null)) as { message?: string } | null)?.message ??
        "No se pudo salir",
    );
  }
  return (
    <>
      <button type="button" className="btn-secundario" onClick={exit}>
        Salir de la impersonación
      </button>
      <span role="alert">{msg}</span>
    </>
  );
}
