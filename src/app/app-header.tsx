import Link from "next/link";
import { collections } from "@/infrastructure/collections";
import { currentUserOrNull } from "@/infrastructure/http-auth";
import { getDb } from "@/infrastructure/mongo";
import { AppNav } from "./app-nav";
import { LogoutButton } from "./cuentas/logout-button";

const initials = (nombre: string) =>
  nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/**
 * Barra superior: marca, navegación según el rol, quién ha iniciado sesión y cierre de sesión (no durante una
 * impersonación, que es de solo lectura). Durante una impersonación la sesión es la del usuario visto y se indica.
 */
export async function AppHeader() {
  const user = await currentUserOrNull();
  const nombre = user
    ? ((
        await collections(await getDb()).usuario.findOne(
          { _id: user.userId },
          { projection: { nombre: 1 } },
        )
      )?.nombre ?? "")
    : "";
  const rol = user?.impersonatedBy
    ? "Vista de solo lectura"
    : user?.role === "admin"
      ? "Administrador"
      : "Usuario";
  return (
    <header className="cabecera">
      <div className="cabecera__interior">
        <Link href="/" className="marca" aria-label="NeoBanco, inicio">
          <span className="marca__sello" aria-hidden="true" />
          <span className="marca__nombre">NeoBanco</span>
        </Link>
        {user && <AppNav role={user.role} />}
        {user && nombre && (
          <p className="sesion">
            <span className="sesion__avatar" aria-hidden="true">
              {initials(nombre)}
            </span>
            <span className="sesion__texto">
              <span className="sesion__etiqueta">Sesión iniciada como</span>
              <strong className="sesion__nombre">{nombre}</strong>
              <span className="sesion__rol">{rol}</span>
            </span>
          </p>
        )}
        {user && !user.impersonatedBy && <LogoutButton />}
      </div>
    </header>
  );
}
