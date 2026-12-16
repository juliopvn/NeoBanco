import Link from "next/link";
import { notFound } from "next/navigation";
import { DomainError } from "@/domain/errors";
import { getAccountDetail } from "@/infrastructure/accounts";
import { pageUser } from "@/infrastructure/http-auth";
import { getDb } from "@/infrastructure/mongo";
import { Estado, Money } from "../../ui";
import { AccountActions } from "../account-actions";
import { DepositForm, WithdrawForm } from "./money-forms";
import { TransferForm } from "./transfer-form";

export const dynamic = "force-dynamic";

export default async function CuentaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string; deposito?: string }>;
}) {
  const user = await pageUser("usuario");
  const { id } = await params;
  const { page, deposito } = await searchParams;
  let d;
  try {
    d = await getAccountDetail({ db: await getDb() }, user, id, { page });
  } catch (e) {
    if (e instanceof DomainError && (e.code === "NOT_FOUND" || e.code === "VALIDATION_ERROR"))
      notFound();
    throw e;
  }
  const { cuenta } = d;
  return (
    <main>
      <p className="migas">
        <Link href="/cuentas">← Mis cuentas</Link>
      </p>
      <section className="libreta guilloche" aria-label="Resumen de la cuenta">
        <h1 className="iban">{cuenta.iban}</h1>
        <p className="libreta__fila">
          <span>
            Estado: <Estado value={cuenta.estado} />
          </span>
          <span>
            Saldo:{" "}
            <strong className="libreta__saldo">
              <Money cents={cuenta.saldoCents} />
            </strong>
          </span>
        </p>
      </section>
      {deposito === "ok" && (
        <p role="status">
          Pago recibido por Stripe. El saldo se actualiza cuando se confirma el pago (puede tardar
          unos segundos).
        </p>
      )}
      {deposito === "cancelado" && <p role="status">Depósito cancelado: no se ha cobrado nada.</p>}
      {cuenta.estado === "abierta" && (
        <>
          <DepositForm cuentaId={cuenta._id} />
          <WithdrawForm cuentaId={cuenta._id} />
          <TransferForm origenId={cuenta._id} />
          <AccountActions mode="close" cuentaId={cuenta._id} />
        </>
      )}
      <h2>Movimientos</h2>
      {d.movimientos.length === 0 ? (
        <p className="vacio">Esta cuenta aún no tiene movimientos.</p>
      ) : (
        <table>
          <caption>Movimientos, del más reciente al más antiguo</caption>
          <thead>
            <tr>
              <th scope="col">Fecha</th>
              <th scope="col">Concepto</th>
              <th scope="col" className="num">
                Importe
              </th>
              <th scope="col" className="num">
                Saldo
              </th>
            </tr>
          </thead>
          <tbody>
            {d.movimientos.map((m) => (
              <tr key={m._id}>
                <td>{m.fecha.toISOString().slice(0, 16).replace("T", " ")} UTC</td>
                <td>{m.concepto}</td>
                <td className="num">
                  <Money cents={m.importeCents} signed />
                </td>
                <td className="num">
                  <Money cents={m.saldoPosteriorCents} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <nav aria-label="Paginación">
        {d.page > 1 && <Link href={`/cuentas/${cuenta._id}?page=${d.page - 1}`}>← Anterior</Link>}
        <span>
          {" "}
          Página {d.page} de {d.pages}{" "}
        </span>
        {d.page < d.pages && (
          <Link href={`/cuentas/${cuenta._id}?page=${d.page + 1}`}>Siguiente →</Link>
        )}
      </nav>
    </main>
  );
}
