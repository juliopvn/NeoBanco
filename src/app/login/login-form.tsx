"use client";

import { useState, type FormEvent } from "react";

export function LoginForm({ failedLink }: { failedLink: boolean }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "limit" | "error">("idle");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") ?? "");
    setState("sending");
    try {
      const res = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      setState(res.status === 202 ? "sent" : res.status === 429 ? "limit" : "error");
    } catch {
      setState("error");
    }
  }

  return (
    <>
      {failedLink && (
        <p role="alert">El enlace no es válido, ha caducado o ya se usó. Pide uno nuevo.</p>
      )}
      <form onSubmit={onSubmit}>
        <label htmlFor="email">Correo electrónico</label>
        <input id="email" name="email" type="email" required autoComplete="email" />
        <button type="submit" disabled={state === "sending"}>
          Enviarme el enlace
        </button>
      </form>
      <p role="status">
        {state === "sent" && "Si el correo está registrado, recibirás un enlace de acceso."}
        {state === "limit" && "Demasiadas solicitudes. Inténtalo en unos minutos."}
        {state === "error" && "No se pudo enviar el enlace. Inténtalo más tarde."}
      </p>
    </>
  );
}
