import { Capacidades } from "../capacidades";
import { LoginForm } from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="acceso">
      <section className="acceso__landing guilloche" aria-labelledby="que-es">
        <p className="acceso__sobre">Neobanco de formación</p>
        <h2 id="que-es">Cada euro queda anotado en un libro que siempre cuadra.</h2>
        <Capacidades compacta />
        <p className="acceso__pie">Proyecto de formación: los pagos se hacen en modo de prueba.</p>
      </section>
      <section className="acceso__form" aria-labelledby="titulo-acceso">
        <h1 id="titulo-acceso">Acceder a NeoBanco</h1>
        <p className="acceso__nota">
          Te enviamos un enlace de un solo uso, válido 15 minutos. No hace falta contraseña.
        </p>
        <LoginForm failedLink={error === "token_invalid"} />
      </section>
    </main>
  );
}
