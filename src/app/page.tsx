import Link from "next/link";
import { currentUserOrNull } from "@/infrastructure/http-auth";
import { Capacidades } from "./capacidades";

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
      {!user && (
        <>
          <section className="inicio__mas" aria-labelledby="que-puedes-hacer">
            <h2 id="que-puedes-hacer">Qué puedes hacer</h2>
            <Capacidades />
          </section>
          <section className="inicio__mas" aria-labelledby="como-se-entra">
            <h2 id="como-se-entra">Cómo se entra</h2>
            <ol className="pasos">
              <li>
                <strong>Escribe tu correo.</strong> Si está registrado, te enviamos un enlace.
              </li>
              <li>
                <strong>Abre el enlace.</strong> Es de un solo uso y caduca a los 15 minutos.
              </li>
              <li>
                <strong>Gestiona tu dinero.</strong> Cada movimiento queda anotado en el libro
                contable.
              </li>
            </ol>
          </section>
        </>
      )}
    </main>
  );
}
