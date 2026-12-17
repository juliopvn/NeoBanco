import Link from "next/link";
import { listAccounts } from "@/infrastructure/accounts";
import { pageUser } from "@/infrastructure/http-auth";
import { listMandates } from "@/infrastructure/mandates";
import { getContext } from "@/infrastructure/mongo";
import { Estado } from "../ui";
import { CancelMandateButton, MandateForm } from "./mandate-forms";

export const dynamic = "force-dynamic";

export default async function MandatosPage() {
  const user = await pageUser("usuario");
  const ctx = await getContext();
  const [cuentas, mandatos] = await Promise.all([listAccounts(ctx, user), listMandates(ctx, user)]);
  return (
    <main>
      <p className="migas">
        <Link href="/cuentas">← Mis cuentas</Link>
      </p>
      <h1>Mis mandatos de domiciliación</h1>
      {mandatos.length === 0 ? (
        <p className="vacio">Aún no tienes mandatos. Crea el primero con el formulario de abajo.</p>
      ) : (
        <table>
          <caption>Mandatos</caption>
          <thead>
            <tr>
              <th scope="col">Referencia</th>
              <th scope="col">Empresa</th>
              <th scope="col">Cuenta asociada</th>
              <th scope="col">Alta (UTC)</th>
              <th scope="col">Estado</th>
              <th scope="col">Acción</th>
            </tr>
          </thead>
          <tbody>
            {mandatos.map(({ mandato: m, iban }) => (
              <tr key={m._id}>
                <td>{m.referenciaMandato}</td>
                <td>{m.empresa}</td>
                <td className="iban">{iban}</td>
                <td>{m.fecha.toISOString().slice(0, 10)}</td>
                <td>
                  <Estado value={m.estado} />
                </td>
                <td>
                  {m.estado === "activa" && (
                    <CancelMandateButton id={m._id} referencia={m.referenciaMandato} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <MandateForm
        cuentas={cuentas
          .filter((c) => c.estado === "abierta")
          .map((c) => ({ id: c._id, iban: c.iban }))}
      />
    </main>
  );
}
