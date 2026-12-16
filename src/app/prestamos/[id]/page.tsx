import Link from "next/link";
import { notFound } from "next/navigation";
import { DomainError } from "@/domain/errors";
import { formatCents } from "@/domain/money";
import { DOC_MAX_COUNT } from "@/domain/prestamos";
import { pageUser } from "@/infrastructure/http-auth";
import { getLoan } from "@/infrastructure/loans";
import { getContext } from "@/infrastructure/mongo";
import { Estado, Money } from "../../ui";
import { AcceptButton, DocumentForm } from "./loan-actions";

export const dynamic = "force-dynamic";

export default async function PrestamoPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await pageUser("usuario");
  const { id } = await params;
  let d;
  try {
    d = await getLoan(await getContext(), user, id);
  } catch (e) {
    if (e instanceof DomainError && e.code === "NOT_FOUND") notFound();
    throw e;
  }
  const { loan, rows } = d;
  const docs = loan.documentos ?? [];
  return (
    <main>
      <p className="migas">
        <Link href="/prestamos">← Mis préstamos</Link>
      </p>
      <h1>
        Préstamo {loan.tipo} de {formatCents(loan.cantidadCents)}
      </h1>
      <p>
        Estado: <Estado value={loan.estado} />
        {loan.motivoRechazo && <> · Motivo del rechazo: {loan.motivoRechazo}</>}
      </p>
      {loan.estado === "aprobado" && (
        <>
          <p>
            Aprobado el {loan.fechaAprobacion?.toISOString().slice(0, 10)}. Tienes 7 días para
            aceptarlo; al aceptarlo se abona en tu cuenta.
          </p>
          <AcceptButton id={loan._id} />
        </>
      )}

      <section aria-labelledby="resumen">
        <h2 id="resumen">Resumen (informativo)</h2>
        <dl>
          <dt>TIN</dt>
          <dd>{d.tinPercent} %</dd>
          <dt>Plazo</dt>
          <dd>{loan.meses} meses</dd>
          <dt>Cuota mensual</dt>
          <dd>
            <Money cents={d.cuotaMensualCents} />
          </dd>
          <dt>Total de intereses</dt>
          <dd>
            <Money cents={d.totalInteresesCents} />
          </dd>
          <dt>Total a pagar</dt>
          <dd>
            <Money cents={d.totalCents} />
          </dd>
        </dl>
        <p>
          Este cuadro es solo informativo: NeoBanco no cobra cuotas ni genera movimientos por él.
        </p>
        <details>
          <summary>Ver cuadro de amortización completo</summary>
          <table>
            <caption>Cuadro de amortización (sistema francés)</caption>
            <thead>
              <tr>
                <th scope="col">Mes</th>
                <th scope="col" className="num">
                  Cuota
                </th>
                <th scope="col" className="num">
                  Intereses
                </th>
                <th scope="col" className="num">
                  Capital
                </th>
                <th scope="col" className="num">
                  Saldo pendiente
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.mes}>
                  <td>{r.mes}</td>
                  <td className="num">{formatCents(r.cuotaCents)}</td>
                  <td className="num">{formatCents(r.interesesCents)}</td>
                  <td className="num">{formatCents(r.capitalCents)}</td>
                  <td className="num">{formatCents(r.saldoCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>

      <section aria-labelledby="documentos">
        <h2 id="documentos">Documentos adjuntos</h2>
        {docs.length === 0 ? (
          <p className="vacio">Sin documentos.</p>
        ) : (
          <ul>
            {docs.map((doc) => (
              <li key={doc.id}>
                <a href={`/api/prestamos/${loan._id}/documentos/${doc.id}`}>{doc.nombre}</a> (
                {Math.ceil(doc.sizeBytes / 1024)} KB)
              </li>
            ))}
          </ul>
        )}
        {loan.estado === "solicitado" && docs.length < DOC_MAX_COUNT && (
          <DocumentForm id={loan._id} />
        )}
      </section>
    </main>
  );
}
