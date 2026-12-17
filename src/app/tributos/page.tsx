import Link from "next/link";
import { listAccounts } from "@/infrastructure/accounts";
import { pageUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";
import { listPayments, listTributos } from "@/infrastructure/tributos";
import { Money } from "../ui";
import { TaxForm } from "./tax-form";

export const dynamic = "force-dynamic";

export default async function TributosPage() {
  const user = await pageUser("usuario");
  const ctx = await getContext();
  const [cuentas, tributos, pagos] = await Promise.all([
    listAccounts(ctx, user),
    listTributos(ctx),
    listPayments(ctx, user),
  ]);
  return (
    <main>
      <p className="migas">
        <Link href="/cuentas">← Mis cuentas</Link>
      </p>
      <h1>Pago de tributos</h1>
      <TaxForm
        tributos={tributos.map((t) => ({ id: t._id, label: `${t.emisora} — ${t.ayto}` }))}
        cuentas={cuentas
          .filter((c) => c.estado === "abierta")
          .map((c) => ({ id: c._id, iban: c.iban }))}
      />
      <h2>Mis pagos</h2>
      {pagos.length === 0 ? (
        <p className="vacio">Aún no has pagado ningún tributo.</p>
      ) : (
        <table>
          <caption>Pagos de tributos</caption>
          <thead>
            <tr>
              <th scope="col">Fecha (UTC)</th>
              <th scope="col">Tributo</th>
              <th scope="col">Referencia</th>
              <th scope="col" className="num">
                Importe
              </th>
              <th scope="col">Pagado con la cuenta</th>
              <th scope="col">Justificante</th>
            </tr>
          </thead>
          <tbody>
            {pagos.map(({ pago, iban }) => (
              <tr key={pago._id}>
                <td>{pago.fecha.toISOString().slice(0, 16).replace("T", " ")}</td>
                <td>{pago.emisora}</td>
                <td>{pago.referencia}</td>
                <td className="num">
                  <Money cents={pago.importeCents} />
                </td>
                <td className="iban">{iban}</td>
                <td>
                  <a href={`/api/pagos-tributo/${pago._id}/justificante`}>Descargar PDF</a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
