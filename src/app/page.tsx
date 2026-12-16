import Link from "next/link";
import { currentUserOrNull } from "@/infrastructure/http-auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await currentUserOrNull();
  return (
    <main className="inicio">
      <section className="inicio__tesis" aria-labelledby="titulo-inicio">
        <p className="inicio__sobre">Neobanco de formación</p>
        <h1 id="titulo-inicio">NeoBanco</h1>
        <p className="inicio__lema">
          Cada euro que entra o sale queda anotado en un libro contable que siempre cuadra.
        </p>
        <p className="inicio__acciones">
          {!user && (
            <Link href="/login" className="btn">
              Acceder
            </Link>
          )}
          {user?.role === "usuario" && (
            <Link href="/cuentas" className="btn">
              Mis cuentas
            </Link>
          )}
          {user?.role === "admin" && (
            <Link href="/admin" className="btn">
              Panel de administración
            </Link>
          )}
        </p>
      </section>
      <div className="inicio__sello guilloche" aria-hidden="true" />
    </main>
  );
}
