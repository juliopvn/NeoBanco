import Link from "next/link";
import { notFound } from "next/navigation";
import { DomainError } from "@/domain/errors";
import { maskCard } from "@/domain/tarjetas";
import { cardMovements, drawnCredit, spentToday } from "@/infrastructure/cards";
import { pageUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";
import { Estado, Money } from "../../ui";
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
      <p className="migas">
        <Link href="/tarjetas">← Mis tarjetas</Link>
      </p>
      <section className="tarjeta-visual guilloche" aria-label="Resumen de la tarjeta">
        <h1>
          {credito ? "Crédito" : "Débito"} {maskCard(t.last4)}
        </h1>
        <p className="tarjeta-visual__fila">
          <span>
            Estado: <Estado value={t.estado} />
          </span>
          <span>
            Límite{credito ? "" : " diario"}:{" "}
            <strong>
              <Money cents={t.limiteCents} />
            </strong>
          </span>
          <span>
            {credito ? "Dispuesto" : "Gastado hoy (UTC)"}:{" "}
            <strong>
              <Money cents={consumo} />
            </strong>
          </span>
        </p>
        <meter
          className="tarjeta-visual__uso"
          min={0}
          max={t.limiteCents}
          value={Math.min(consumo, t.limiteCents)}
          aria-label={
            credito ? "Crédito dispuesto sobre el límite" : "Gasto de hoy sobre el límite diario"
          }
        />
      </section>
      {t.estado === "activa" && (
        <>
          <PurchaseForm tarjetaId={t._id} />
          <CardActions tarjetaId={t._id} credito={credito} dispuestoCents={consumo} />
        </>
      )}
      <h2>Movimientos de la tarjeta</h2>
      {d.movimientos.length === 0 ? (
        <p className="vacio">Esta tarjeta aún no tiene compras.</p>
      ) : (
        <table>
          <caption>Compras, de la más reciente a la más antigua</caption>
          <thead>
            <tr>
              <th scope="col">Fecha</th>
              <th scope="col">Concepto</th>
              <th scope="col" className="num">
                Importe
              </th>
              {credito && <th scope="col">Liquidado</th>}
            </tr>
          </thead>
          <tbody>
            {d.movimientos.map((m) => (
              <tr key={m._id}>
                <td>{m.fecha.toISOString().slice(0, 16).replace("T", " ")} UTC</td>
                <td>{m.concepto}</td>
                <td className="num">
                  <Money cents={m.importeCents} />
                </td>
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
