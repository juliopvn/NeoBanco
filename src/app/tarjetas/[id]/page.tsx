import Link from "next/link";
import { notFound } from "next/navigation";
import { DomainError } from "@/domain/errors";
import { formatCents } from "@/domain/money";
import { maskCard } from "@/domain/tarjetas";
import { cardMovements, drawnCredit, spentToday } from "@/infrastructure/cards";
import { pageUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";
import { CardActions, PurchaseForm } from "./card-forms";

export const dynamic = "force-dynamic";

export default async function TarjetaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const user = await pageUser("usuario");
  const { id } = await params;
  const { page } = await searchParams;
  const ctx = await getContext();
  let d;
  try {
    d = await cardMovements(ctx, user, id, { page });
  } catch (e) {
    if (e instanceof DomainError && (e.code === "NOT_FOUND" || e.code === "VALIDATION_ERROR"))
      notFound();
    throw e;
  }
  const t = d.tarjeta;
  const credito = t.tipo === "credito";
  const consumo = credito
    ? await drawnCredit(ctx.db, t._id)
    : await spentToday(ctx.db, t._id, new Date());
  return (
    <main>
      <p>
        <Link href="/tarjetas">← Mis tarjetas</Link>
      </p>
      <h1>
        {credito ? "Crédito" : "Débito"} {maskCard(t.last4)}
      </h1>
      <p>
        Estado: <strong>{t.estado}</strong> · Límite {credito ? "" : "diario "}:{" "}
        <strong>{formatCents(t.limiteCents)}</strong> ·{" "}
        {credito ? "Dispuesto" : "Gastado hoy (UTC)"}: <strong>{formatCents(consumo)}</strong>
      </p>
      {t.estado === "activa" && (
        <>
          <PurchaseForm tarjetaId={t._id} />
          <CardActions tarjetaId={t._id} credito={credito} dispuestoCents={consumo} />
        </>
      )}
      <h2>Movimientos de la tarjeta</h2>
      {d.movimientos.length === 0 ? (
        <p>Sin movimientos.</p>
      ) : (
        <table>
          <caption>Compras, de la más reciente a la más antigua</caption>
          <thead>
            <tr>
              <th scope="col">Fecha</th>
              <th scope="col">Concepto</th>
              <th scope="col">Importe</th>
              {credito && <th scope="col">Liquidado</th>}
            </tr>
          </thead>
          <tbody>
            {d.movimientos.map((m) => (
              <tr key={m._id}>
                <td>{m.fecha.toISOString().slice(0, 16).replace("T", " ")} UTC</td>
                <td>{m.concepto}</td>
                <td>{formatCents(m.importeCents)}</td>
                {credito && <td>{m.movimiento_id ? "Sí" : "No"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <nav aria-label="Paginación">
        {d.page > 1 && <Link href={`/tarjetas/${t._id}?page=${d.page - 1}`}>← Anterior</Link>}
        <span>
          {" "}
          Página {d.page} de {d.pages}{" "}
        </span>
        {d.page < d.pages && (
          <Link href={`/tarjetas/${t._id}?page=${d.page + 1}`}>Siguiente →</Link>
        )}
      </nav>
    </main>
  );
}
