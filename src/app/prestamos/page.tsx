import Link from "next/link";
import { formatCents } from "@/domain/money";
import { LOAN_MAX_CENTS, LOAN_MAX_MONTHS } from "@/domain/prestamos";
import { listAccounts } from "@/infrastructure/accounts";
import { pageUser } from "@/infrastructure/http-auth";
import { listLoans } from "@/infrastructure/loans";
import { getContext } from "@/infrastructure/mongo";
import { Estado, Money } from "../ui";
import { LoanForm } from "./loan-form";

export const dynamic = "force-dynamic";

const TIPOS = { personal: "Personal", coche: "Coche", hipoteca: "Hipoteca simplificada" } as const;

export default async function PrestamosPage() {
  const user = await pageUser("usuario");
  const ctx = await getContext();
  const [cuentas, prestamos] = await Promise.all([listAccounts(ctx, user), listLoans(ctx, user)]);
  const ibanOf = new Map(cuentas.map((c) => [c._id, c.iban]));
  return (
    <main>
      <p className="migas">
        <Link href="/cuentas">← Mis cuentas</Link>
      </p>
      <h1>Mis préstamos</h1>
      {prestamos.length === 0 ? (
        <p className="vacio">Aún no has solicitado ningún préstamo.</p>
      ) : (
        <table>
          <caption>Solicitudes de préstamo</caption>
          <thead>
            <tr>
              <th scope="col">Fecha (UTC)</th>
              <th scope="col">Tipo</th>
              <th scope="col" className="num">
                Cantidad
              </th>
              <th scope="col">Meses</th>
              <th scope="col">TIN</th>
              <th scope="col">Cuenta destino</th>
              <th scope="col">Estado</th>
            </tr>
          </thead>
          <tbody>
            {prestamos.map(({ loan, tinPercent }) => (
              <tr key={loan._id}>
                <td>
                  <Link href={`/prestamos/${loan._id}`}>
                    {loan.fecha.toISOString().slice(0, 10)}
                  </Link>
                </td>
                <td>{TIPOS[loan.tipo]}</td>
                <td className="num">
                  <Money cents={loan.cantidadCents} />
                </td>
                <td>{loan.meses}</td>
                <td>{tinPercent} %</td>
                <td className="iban">{ibanOf.get(loan.cuenta_id)}</td>
                <td>
                  <Estado value={loan.estado} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <LoanForm
        cuentas={cuentas
          .filter((c) => c.estado === "abierta")
          .map((c) => ({ id: c._id, iban: c.iban }))}
        maxMeses={LOAN_MAX_MONTHS}
        maxEuros={formatCents(LOAN_MAX_CENTS)}
      />
    </main>
  );
}
