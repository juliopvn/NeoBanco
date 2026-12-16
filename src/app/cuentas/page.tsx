import Link from "next/link";
import { listAccounts } from "@/infrastructure/accounts";
import { pageUser } from "@/infrastructure/http-auth";
import { getDb } from "@/infrastructure/mongo";
import { Estado, Money } from "../ui";
import { AccountActions } from "./account-actions";

export const dynamic = "force-dynamic";

export default async function CuentasPage() {
  const user = await pageUser("usuario");
  const cuentas = await listAccounts({ db: await getDb() }, user);
  return (
    <main>
      <h1>Mis cuentas</h1>
      {cuentas.length === 0 ? (
        <p className="vacio">Aún no tienes cuentas. Abre la primera con el botón de abajo.</p>
      ) : (
        <table>
          <caption>Cuentas</caption>
          <thead>
            <tr>
              <th scope="col">IBAN</th>
              <th scope="col">Estado</th>
              <th scope="col" className="num">
                Saldo
              </th>
            </tr>
          </thead>
          <tbody>
            {cuentas.map((c) => (
              <tr key={c._id}>
                <td>
                  <Link href={`/cuentas/${c._id}`} className="iban">
                    {c.iban}
                  </Link>
                </td>
                <td>
                  <Estado value={c.estado} />
                </td>
                <td className="num">
                  <Money cents={c.saldoCents} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <AccountActions mode="open" />
    </main>
  );
}
