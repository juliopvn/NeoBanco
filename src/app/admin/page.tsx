import { formatCents } from "@/domain/money";
import {
  listActiveMandates,
  listAllAccounts,
  listLoansByState,
  listUsers,
} from "@/infrastructure/admin";
import { pageUser } from "@/infrastructure/http-auth";
import { getContext } from "@/infrastructure/mongo";
import { ChargeMandateForm, ImpersonateButton, LoanDecision } from "./admin-actions";

export const dynamic = "force-dynamic";

const TIPOS = { personal: "Personal", coche: "Coche", hipoteca: "Hipoteca simplificada" } as const;

export default async function AdminPage() {
  const admin = await pageUser("admin");
  const ctx = await getContext();
  const all = { page: 1, size: 100 };
  const [usuarios, cuentas, prestamos, mandatos] = await Promise.all([
    listUsers(ctx, admin, all),
    listAllAccounts(ctx, admin, all),
    listLoansByState(ctx, admin, "solicitado", all),
    listActiveMandates(ctx, admin, all),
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
                <td>{u.role}</td>
                <td>{n}</td>
                <td>
                  {u.role === "usuario" && <ImpersonateButton id={u._id} nombre={u.nombre} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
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
              <th scope="col">Saldo</th>
            </tr>
          </thead>
          <tbody>
            {cuentas.items.map(({ cuenta: c, titular }) => (
              <tr key={c._id}>
                <td>{c.iban}</td>
                <td>{titular}</td>
                <td>{c.estado}</td>
                <td>{formatCents(c.saldoCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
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
                <th scope="col">Cantidad</th>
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
                  <td>{formatCents(loan.cantidadCents)}</td>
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
                  <td>{iban}</td>
                  <td>
                    <ChargeMandateForm id={m._id} referencia={m.referenciaMandato} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
