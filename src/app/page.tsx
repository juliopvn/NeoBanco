import Link from "next/link";
import { currentUserOrNull } from "@/infrastructure/http-auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await currentUserOrNull();
  return (
    <main>
      <h1>NeoBanco</h1>
      <p>
        {!user && <Link href="/login">Acceder</Link>}
        {user?.role === "usuario" && <Link href="/cuentas">Mis cuentas</Link>}
        {user?.role === "admin" && <Link href="/admin">Panel de administración</Link>}
      </p>
    </main>
  );
}
