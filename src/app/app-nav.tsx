"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const USUARIO = [
  { href: "/cuentas", label: "Cuentas" },
  { href: "/tarjetas", label: "Tarjetas" },
  { href: "/mandatos", label: "Mandatos" },
  { href: "/tributos", label: "Tributos" },
  { href: "/prestamos", label: "Préstamos" },
] as const;
const ADMIN = [{ href: "/admin", label: "Administración" }] as const;

/** Navegación principal; marca con aria-current la sección en la que estás. */
export function AppNav({ role }: { role: "usuario" | "admin" }) {
  const path = usePathname();
  const items = role === "admin" ? ADMIN : USUARIO;
  return (
    <nav aria-label="Principal" className="nav">
      {items.map((i) => {
        const here = path === i.href || path.startsWith(`${i.href}/`);
        return (
          <Link key={i.href} href={i.href} aria-current={here ? "page" : undefined}>
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
