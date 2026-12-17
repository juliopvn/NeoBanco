import type { Collection, Db, Document, Filter, MongoClient } from "mongodb";
import type { SessionUser } from "@/domain/auth";
import { pageSchema, parseOrThrow } from "@/domain/cuentas";
import { DomainError } from "@/domain/errors";
import { LOAN_STATES } from "@/domain/entities";
import { collections } from "./collections";
import { expireDueLoans } from "./loans";

type Ctx = { client: MongoClient; db: Db; now?: () => Date };

function assertAdmin(user: SessionUser) {
  if (user.role !== "admin" || user.impersonatedBy)
    throw new DomainError("FORBIDDEN", "solo el admin");
}

async function paged<T extends Document>(
  col: Collection<T>,
  filter: Filter<T>,
  rawPage: unknown,
  sort: Record<string, 1 | -1>,
) {
  const { page, size } = parseOrThrow(pageSchema, rawPage ?? {});
  const [items, total] = await Promise.all([
    col
      .find(filter)
      .sort(sort)
      .skip((page - 1) * size)
      .limit(size)
      .toArray(),
    col.countDocuments(filter),
  ]);
  return { items, page, size, total, pages: Math.max(1, Math.ceil(total / size)) };
}

/** FR-080: usuarios (nombre, email y rol; nunca el DNI) con su número de cuentas. */
export async function listUsers(ctx: Ctx, admin: SessionUser, rawPage?: unknown) {
  assertAdmin(admin);
  const r = await paged(collections(ctx.db).usuario, {}, rawPage, { createdAt: 1, _id: 1 });
  const counts = await collections(ctx.db)
    .cuenta.aggregate<{ _id: string; n: number }>([
      { $match: { usuario_id: { $in: r.items.map((u) => u._id) } } },
      { $group: { _id: "$usuario_id", n: { $sum: 1 } } },
    ])
    .toArray();
  const n = new Map(counts.map((c) => [c._id, c.n]));
  return { ...r, items: r.items.map((u) => ({ usuario: u, cuentas: n.get(u._id) ?? 0 })) };
}

/** FR-080: todas las cuentas, con el nombre de su titular. */
export async function listAllAccounts(ctx: Ctx, admin: SessionUser, rawPage?: unknown) {
  assertAdmin(admin);
  const r = await paged(collections(ctx.db).cuenta, {}, rawPage, { createdAt: 1, _id: 1 });
  const owners = await collections(ctx.db)
    .usuario.find({ _id: { $in: r.items.map((c) => c.usuario_id) } })
    .toArray();
  const name = new Map(owners.map((u) => [u._id, u.nombre]));
  return {
    ...r,
    items: r.items.map((cuenta) => ({ cuenta, titular: name.get(cuenta.usuario_id) ?? "" })),
  };
}

/** FR-080: solicitudes de préstamo por estado (por defecto, las pendientes), con la expiración al día. */
export async function listLoansByState(
  ctx: Ctx,
  admin: SessionUser,
  estado: string | undefined,
  rawPage?: unknown,
) {
  assertAdmin(admin);
  const wanted = estado ?? "solicitado";
  if (!(LOAN_STATES as readonly string[]).includes(wanted)) {
    throw new DomainError("VALIDATION_ERROR", `estado no válido: ${wanted}`);
  }
  await expireDueLoans(ctx);
  const r = await paged(
    collections(ctx.db).solicitudPrestamo,
    { estado: wanted as (typeof LOAN_STATES)[number] },
    rawPage,
    { createdAt: 1, _id: 1 },
  );
  const owners = await collections(ctx.db)
    .usuario.find({ _id: { $in: r.items.map((l) => l.usuario_id) } })
    .toArray();
  const name = new Map(owners.map((u) => [u._id, u.nombre]));
  return {
    ...r,
    items: r.items.map((loan) => ({ loan, solicitante: name.get(loan.usuario_id) ?? "" })),
  };
}

/** Ampliación de FR-080 (v0.10): mandatos activos, para que el admin pueda emitir cargos (FR-053). */
export async function listActiveMandates(ctx: Ctx, admin: SessionUser, rawPage?: unknown) {
  assertAdmin(admin);
  const r = await paged(collections(ctx.db).domiciliacion, { estado: "activa" }, rawPage, {
    createdAt: 1,
    _id: 1,
  });
  const accounts = await collections(ctx.db)
    .cuenta.find({ _id: { $in: r.items.map((m) => m.cuenta_id) } })
    .toArray();
  const iban = new Map(accounts.map((c) => [c._id, c.iban]));
  return {
    ...r,
    items: r.items.map((mandato) => ({ mandato, iban: iban.get(mandato.cuenta_id) ?? "" })),
  };
}
