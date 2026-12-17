import Link from "next/link";
import { maskCard } from "@/domain/tarjetas";
import { listAccounts } from "@/infrastructure/accounts";
import { listCards } from "@/infrastructure/cards";
import { pageUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";
import { Estado, Money } from "../ui";
import { CardForm } from "./card-form";

export const dynamic = "force-dynamic";

export default async function TarjetasPage() {
  const user = await pageUser("usuario");
  const ctx = await getContext();
  const [cuentas, tarjetas] = await Promise.all([listAccounts(ctx, user), listCards(ctx, user)]);
  const ibanOf = new Map(cuentas.map((c) => [c._id, c.iban]));
  return (
    <main>
      <p className="migas">
        <Link href="/cuentas">← Mis cuentas</Link>
      </p>
      <h1>Mis tarjetas</h1>
      {tarjetas.length === 0 ? (
        <p className="vacio">Aún no tienes tarjetas. Crea la primera con el formulario de abajo.</p>
      ) : (
        <table>
          <caption>Tarjetas</caption>
          <thead>
            <tr>
              <th scope="col">Tarjeta</th>
              <th scope="col">Tipo</th>
              <th scope="col">Cuenta</th>
              <th scope="col" className="num">
                Límite
              </th>
              <th scope="col" className="num">
                Consumo
              </th>
              <th scope="col">Estado</th>
            </tr>
          </thead>
          <tbody>
            {tarjetas.map(({ tarjeta: t, consumoCents }) => (
              <tr key={t._id}>
                <td>
                  <Link href={`/tarjetas/${t._id}`}>{maskCard(t.last4)}</Link>
                </td>
                <td>{t.tipo === "credito" ? "Crédito" : "Débito"}</td>
                <td className="iban">{ibanOf.get(t.cuenta_id)}</td>
                <td className="num">
                  <Money cents={t.limiteCents} />
                </td>
                <td className="num">
                  <Money cents={consumoCents} /> {t.tipo === "credito" ? "dispuesto" : "hoy"}
                </td>
                <td>
                  <Estado value={t.estado} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <CardForm
        cuentas={cuentas
          .filter((c) => c.estado === "abierta")
          .map((c) => ({ id: c._id, iban: c.iban }))}
      />
    </main>
  );
}
