import Link from "next/link";
import {
  listActiveMandates,
  listAllAccounts,
  listLoansByState,
  listUsers,
} from "@/infrastructure/admin";
import { pageUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";
import { Estado, Money } from "../ui";
import { ChargeMandateForm, ImpersonateButton, LoanDecision } from "./admin-actions";

export const dynamic = "force-dynamic";

const TIPOS = { personal: "Personal", coche: "Coche", hipoteca: "Hipoteca simplificada" } as const;

const SECCIONES = ["usuarios", "cuentas", "prestamos", "mandatos"] as const;
type Seccion = (typeof SECCIONES)[number];
type Params = Partial<Record<Seccion, string>>;
const PAGE_SIZE = 10; // el de la spec 03.1 §1

/** Página pedida en la URL: entero >= 1; cualquier otra cosa es la 1. */
const pageOf = (raw: string | undefined) => {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 ? n : 1;
};

/** Si se pide una página que ya no existe (p. ej. tras aprobar el último de la última página), se muestra la última. */
async function fetchPage<T extends { page: number; pages: number }>(
  fn: (page: number) => Promise<T>,
  page: number,
): Promise<T> {
  const r = await fn(page);
  return r.page > r.pages ? fn(r.pages) : r;
}

/** FR-080: paginación visual de cada tabla; cada una guarda su página en su propio parámetro de la URL. */
function Pager({
  seccion,
  page,
  pages,
  params,
}: {
  seccion: Seccion;
  page: number;
  pages: number;
  params: Params;
}) {
  const href = (n: number) => {
    const q = new URLSearchParams();
    for (const k of SECCIONES) {
      const v = k === seccion ? n : pageOf(params[k]);
      if (v > 1) q.set(k, String(v));
    }
    const qs = q.toString();
    return qs ? `/admin?${qs}` : "/admin";
  };
  return (
    <nav aria-label={`Paginación de ${seccion}`}>
      {page > 1 && <Link href={href(page - 1)}>← Anterior</Link>}
      <span>
        {" "}
        Página {page} de {pages}{" "}
      </span>
      {page < pages && <Link href={href(page + 1)}>Siguiente →</Link>}
    </nav>
  );
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<Params> }) {
  const admin = await pageUser("admin");
  const ctx = await getContext();
  const params = await searchParams;
  const size = PAGE_SIZE;
  const [usuarios, cuentas, prestamos, mandatos] = await Promise.all([
    fetchPage((page) => listUsers(ctx, admin, { page, size }), pageOf(params.usuarios)),
    fetchPage((page) => listAllAccounts(ctx, admin, { page, size }), pageOf(params.cuentas)),
    fetchPage(
      (page) => listLoansByState(ctx, admin, "solicitado", { page, size }),
      pageOf(params.prestamos),
    ),
    fetchPage((page) => listActiveMandates(ctx, admin, { page, size }), pageOf(params.mandatos)),
  ]);
  return (
    <main>
      <h1>Panel de administración</h1>

      <section aria-labelledby="usuarios">
        <h2 id="usuarios">Usuarios ({usuarios.total})</h2>
        <table>
          <caption>Usuarios</caption>
          <thead>
            <tr>
              <th scope="col">Nombre</th>
              <th scope="col">Email</th>
              <th scope="col">Rol</th>
              <th scope="col">Cuentas</th>
              <th scope="col">Acción</th>
            </tr>
          </thead>
          <tbody>
            {usuarios.items.map(({ usuario: u, cuentas: n }) => (
              <tr key={u._id}>
                <td>{u.nombre}</td>
                <td>{u.email}</td>
                <td>
                  <Estado value={u.role} />
                </td>
                <td>{n}</td>
                <td>
                  {u.role === "usuario" && <ImpersonateButton id={u._id} nombre={u.nombre} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pager seccion="usuarios" page={usuarios.page} pages={usuarios.pages} params={params} />
      </section>

      <section aria-labelledby="cuentas">
        <h2 id="cuentas">Cuentas ({cuentas.total})</h2>
        <table>
          <caption>Cuentas</caption>
          <thead>
            <tr>
              <th scope="col">IBAN</th>
              <th scope="col">Titular</th>
              <th scope="col">Estado</th>
              <th scope="col" className="num">
                Saldo
              </th>
            </tr>
          </thead>
          <tbody>
            {cuentas.items.map(({ cuenta: c, titular }) => (
              <tr key={c._id}>
                <td className="iban">{c.iban}</td>
                <td>{titular}</td>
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
        <Pager seccion="cuentas" page={cuentas.page} pages={cuentas.pages} params={params} />
      </section>

      <section aria-labelledby="prestamos">
        <h2 id="prestamos">Préstamos pendientes ({prestamos.total})</h2>
        {prestamos.items.length === 0 ? (
          <p>No hay solicitudes pendientes.</p>
        ) : (
          <table>
            <caption>Solicitudes de préstamo pendientes</caption>
            <thead>
              <tr>
                <th scope="col">Solicitante</th>
                <th scope="col">Tipo</th>
                <th scope="col" className="num">
                  Cantidad
                </th>
                <th scope="col">Meses</th>
                <th scope="col">Documentos</th>
                <th scope="col">Decisión</th>
              </tr>
            </thead>
            <tbody>
              {prestamos.items.map(({ loan, solicitante }) => (
                <tr key={loan._id}>
                  <td>{solicitante}</td>
                  <td>{TIPOS[loan.tipo]}</td>
                  <td className="num">
                    <Money cents={loan.cantidadCents} />
                  </td>
                  <td>{loan.meses}</td>
                  <td>
                    {(loan.documentos ?? []).map((d) => (
                      <a key={d.id} href={`/api/prestamos/${loan._id}/documentos/${d.id}`}>
                        {d.nombre}{" "}
                      </a>
                    ))}
                  </td>
                  <td>
                    <LoanDecision id={loan._id} solicitante={solicitante} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pager seccion="prestamos" page={prestamos.page} pages={prestamos.pages} params={params} />
      </section>

      <section aria-labelledby="mandatos">
        <h2 id="mandatos">Mandatos activos ({mandatos.total})</h2>
        {mandatos.items.length === 0 ? (
          <p>No hay mandatos activos.</p>
        ) : (
          <table>
            <caption>Mandatos activos</caption>
            <thead>
              <tr>
                <th scope="col">Referencia</th>
                <th scope="col">Empresa</th>
                <th scope="col">Cuenta</th>
                <th scope="col">Cargo</th>
              </tr>
            </thead>
            <tbody>
              {mandatos.items.map(({ mandato: m, iban }) => (
                <tr key={m._id}>
                  <td>{m.referenciaMandato}</td>
                  <td>{m.empresa}</td>
                  <td className="iban">{iban}</td>
                  <td>
                    <ChargeMandateForm id={m._id} referencia={m.referenciaMandato} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pager seccion="mandatos" page={mandatos.page} pages={mandatos.pages} params={params} />
      </section>
    </main>
  );
}
