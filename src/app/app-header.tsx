import Link from "next/link";
import { currentUserOrNull } from "@/infrastructure/http-auth";
import { AppNav } from "./app-nav";
import { LogoutButton } from "./cuentas/logout-button";

/** Barra superior: marca, navegación según el rol y cierre de sesión (no durante una impersonación, que es de solo lectura). */
export async function AppHeader() {
  const user = await currentUserOrNull();
  return (
    <header className="cabecera">
      <div className="cabecera__interior">
        <Link href="/" className="marca" aria-label="NeoBanco, inicio">
          <span className="marca__sello" aria-hidden="true" />
          <span className="marca__nombre">NeoBanco</span>
        </Link>
        {user && <AppNav role={user.role} />}
        {user && !user.impersonatedBy && <LogoutButton />}
      </div>
    </header>
  );
}
