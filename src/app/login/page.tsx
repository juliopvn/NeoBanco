import { LoginForm } from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="acceso">
      <h1>Acceder a NeoBanco</h1>
      <p className="acceso__nota">
        Te enviamos un enlace de un solo uso, válido 15 minutos. No hace falta contraseña.
      </p>
      <LoginForm failedLink={error === "token_invalid"} />
    </main>
  );
}
