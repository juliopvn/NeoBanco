import Link from "next/link";

export default function Home() {
  return (
    <main>
      <h1>NeoBanco</h1>
      <p>
        <Link href="/cuentas">Mis cuentas</Link> · <Link href="/login">Acceder</Link>
      </p>
    </main>
  );
}
