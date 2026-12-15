import { LoginForm } from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main>
      <h1>Acceder a NeoBanco</h1>
      <LoginForm failedLink={error === "token_invalid"} />
    </main>
  );
}
