import Link from "next/link";
import { formatCents } from "@/domain/money";
import { listAccounts } from "@/infrastructure/accounts";
import { pageUser } from "@/infrastructure/http-auth";
import { getDb } from "@/infrastructure/mongo";
import { AccountActions } from "./account-actions";
import { LogoutButton } from "./logout-button";

export const dynamic = "force-dynamic";

export default async function CuentasPage() {
  const user = await pageUser("usuario");
  const cuentas = await listAccounts({ db: await getDb() }, user);
  return (
    <main>
      <LogoutButton />
      <h1>Mis cuentas</h1>
      <p>
        <Link href="/tarjetas">Mis tarjetas</Link> · <Link href="/mandatos">Mis mandatos</Link> ·{" "}
        <Link href="/tributos">Tributos</Link> · <Link href="/prestamos">Préstamos</Link>
      </p>
      {cuentas.length === 0 ? (
        <p>Aún no tienes cuentas.</p>
      ) : (
        <table>
          <caption>Cuentas</caption>
          <thead>
            <tr>
              <th scope="col">IBAN</th>
              <th scope="col">Estado</th>
              <th scope="col">Saldo</th>
            </tr>
          </thead>
          <tbody>
            {cuentas.map((c) => (
              <tr key={c._id}>
                <td>
                  <Link href={`/cuentas/${c._id}`}>{c.iban}</Link>
                </td>
                <td>{c.estado}</td>
                <td>{formatCents(c.saldoCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <AccountActions mode="open" />
    </main>
  );
}
