"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

const messageOf = async (res: Response, fallback: string) =>
  ((await res.json().catch(() => null)) as { message?: string } | null)?.message ?? fallback;

/** FR-072: aceptar el préstamo aprobado. Misma clave mientras no se confirme, para no abonar dos veces. */
export function AcceptButton({ id }: { id: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const key = useRef(crypto.randomUUID());
  async function accept() {
    setBusy(true);
    const res = await fetch(`/api/prestamos/${id}/aceptar`, {
      method: "POST",
      headers: { "Idempotency-Key": key.current },
    });
    setBusy(false);
    if (res.ok) return router.refresh();
    setMsg(await messageOf(res, "No se pudo aceptar el préstamo."));
  }
  return (
    <section aria-label="Aceptar préstamo">
      <button type="button" onClick={accept} disabled={busy}>
        Aceptar préstamo
      </button>
      <p role="alert">{msg}</p>
    </section>
  );
}

/** FR-079: adjuntar un documento (PDF, PNG o JPEG, hasta 4 MB). */
export function DocumentForm({ id }: { id: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    const res = await fetch(`/api/prestamos/${id}/documentos`, {
      method: "POST",
      body: new FormData(form),
    });
    setBusy(false);
    if (res.ok) {
      form.reset();
      setMsg("");
      return router.refresh();
    }
    setMsg(await messageOf(res, "No se pudo adjuntar el documento."));
  }
  return (
    <form onSubmit={onSubmit}>
      <label htmlFor="archivo">Adjuntar documento (PDF, PNG o JPEG, máx. 4 MB)</label>
      <input
        id="archivo"
        name="archivo"
        type="file"
        accept="application/pdf,image/png,image/jpeg"
        required
      />
      <button type="submit" disabled={busy}>
        Adjuntar
      </button>
      <p role="alert">{msg}</p>
    </form>
  );
}
