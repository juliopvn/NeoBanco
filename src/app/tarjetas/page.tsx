import Link from "next/link";
import { formatCents } from "@/domain/money";
import { maskCard } from "@/domain/tarjetas";
import { listAccounts } from "@/infrastructure/accounts";
import { listCards } from "@/infrastructure/cards";
import { pageUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";
import { CardForm } from "./card-form";

export const dynamic = "force-dynamic";

export default async function TarjetasPage() {
  const user = await pageUser("usuario");
  const ctx = await getContext();
  const [cuentas, tarjetas] = await Promise.all([listAccounts(ctx, user), listCards(ctx, user)]);
  const ibanOf = new Map(cuentas.map((c) => [c._id, c.iban]));
  return (
    <main>
      <p>
        <Link href="/cuentas">← Mis cuentas</Link>
      </p>
      <h1>Mis tarjetas</h1>
      {tarjetas.length === 0 ? (
        <p>Aún no tienes tarjetas.</p>
      ) : (
        <table>
          <caption>Tarjetas</caption>
          <thead>
            <tr>
              <th scope="col">Tarjeta</th>
              <th scope="col">Tipo</th>
              <th scope="col">Cuenta</th>
              <th scope="col">Límite</th>
              <th scope="col">Consumo</th>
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
                <td>{ibanOf.get(t.cuenta_id)}</td>
                <td>{formatCents(t.limiteCents)}</td>
                <td>
                  {formatCents(consumoCents)} {t.tipo === "credito" ? "dispuesto" : "hoy"}
                </td>
                <td>{t.estado}</td>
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
