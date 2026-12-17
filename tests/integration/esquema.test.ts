import type { Document } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auditCreate } from "@/domain/audit";
import { DomainError } from "@/domain/errors";
import { newId } from "@/domain/ids";
import { COLLECTIONS, collections } from "@/infrastructure/collections";
import { createUser, openAccount } from "@/infrastructure/accounts";
import { assertReferences } from "@/infrastructure/integrity";
import { ensureSchema } from "@/infrastructure/schema";
import { createTestDb, fakeDni, fakeEmail, type TestDb } from "../helpers/db";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

const now = new Date();
/** Colección sin tipar: simula una escritura que se salta el dominio. */
const rawCol = (name: string) => t.db.collection<Document & { _id: string }>(name);
const rejects = async (p: Promise<unknown>) => {
  try {
    await p;
    return false;
  } catch {
    return true;
  }
};
async function user() {
  return createUser(t.ctx, { dni: fakeDni(), nombre: "Test", email: fakeEmail(), role: "usuario" });
}

describe("esquema, validadores e índices", () => {
  it("ensureSchema es idempotente y crea las 12 colecciones", async () => {
    await ensureSchema(t.db);
    await ensureSchema(t.db);
    const names = (await t.db.listCollections().toArray()).map((c) => c.name);
    for (const n of COLLECTIONS) expect(names).toContain(n);
  });

  it("varios ensureSchema simultáneos (arranques o seeds a la vez) no fallan, ni en base nueva ni con un uq_dni antiguo", async () => {
    const fresh = await createTestDb(); // ya trae el esquema; la borramos para repetir desde cero
    try {
      await fresh.db.dropDatabase();
      await Promise.all(Array.from({ length: 6 }, () => ensureSchema(fresh.db)));
      const col = fresh.db.collection("usuario");
      await col.dropIndex("uq_dni");
      await col.createIndex({ dni: 1 }, { name: "uq_dni", unique: true });
      await Promise.all(Array.from({ length: 6 }, () => ensureSchema(fresh.db)));
      expect(
        (await col.indexes()).find((i) => i.name === "uq_dni")?.partialFilterExpression,
      ).toEqual({
        dni: { $type: "string" },
      });
    } finally {
      await fresh.close();
    }
  });

  it("índices únicos: email, DNI e IBAN", async () => {
    const u = await user();
    const dup = { dni: fakeDni(), nombre: "X", role: "usuario" as const };
    expect(await rejects(createUser(t.ctx, { ...dup, email: u.email }))).toBe(true);
    expect(await rejects(createUser(t.ctx, { ...dup, dni: u.dni, email: fakeEmail() }))).toBe(true);
    const acc = await openAccount(t.ctx, u._id);
    expect(await rejects(collections(t.db).cuenta.insertOne({ ...acc, _id: newId() }))).toBe(true);
  });

  it("DNI: obligatorio para usuario, opcional para admin; varios admin sin DNI conviven; el DNI duplicado sigue prohibido", async () => {
    const mk = (role: "admin" | "usuario", dni?: string) =>
      createUser(t.ctx, { nombre: "X", role, email: fakeEmail(), ...(dni ? { dni } : {}) });
    expect(await rejects(mk("usuario"))).toBe(true);
    expect((await mk("admin"))._id).toBeTruthy();
    expect((await mk("admin"))._id).toBeTruthy();
    const dni = fakeDni();
    await mk("admin", dni);
    expect(await rejects(mk("usuario", dni))).toBe(true);
    // Mongo también lo exige aunque se salte el dominio
    const raw = rawCol("usuario");
    const base = {
      createdAt: new Date(),
      createdBy: "x",
      updatedAt: new Date(),
      updatedBy: "x",
      nombre: "X",
    };
    expect(
      await rejects(raw.insertOne({ ...base, _id: newId(), email: fakeEmail(), role: "usuario" })),
    ).toBe(true);
    expect(
      await rejects(raw.insertOne({ ...base, _id: newId(), email: fakeEmail(), role: "admin" })),
    ).toBe(false);
  });

  it("ensureSchema recrea un uq_dni antiguo no parcial sin perder datos", async () => {
    const old = await createTestDb();
    try {
      const col = old.db.collection("usuario");
      await col.dropIndex("uq_dni");
      await col.createIndex({ dni: 1 }, { name: "uq_dni", unique: true });
      const u = await createUser(old.ctx, {
        dni: fakeDni(),
        nombre: "X",
        email: fakeEmail(),
        role: "usuario",
      });
      await ensureSchema(old.db);
      const idx = (await col.indexes()).find((i) => i.name === "uq_dni");
      expect(idx?.partialFilterExpression).toEqual({ dni: { $type: "string" } });
      expect(await col.countDocuments({ _id: u._id as never })).toBe(1);
    } finally {
      await old.close();
    }
  });

  it("el índice único de idempotencia impide dos movimientos con la misma (clave, cuenta)", async () => {
    const acc = await openAccount(t.ctx, (await user())._id);
    const mov = {
      _id: newId(),
      ...auditCreate("system", now),
      cuenta_id: acc._id,
      operacionId: newId(),
      idempotencyKey: "dup-idx",
      fecha: now,
      importeCents: 100,
      ifCargo: false,
      tipo: "deposito" as const,
      concepto: "x",
      saldoPosteriorCents: 100,
    };
    await collections(t.db).movimiento.insertOne(mov);
    expect(await rejects(collections(t.db).movimiento.insertOne({ ...mov, _id: newId() }))).toBe(
      true,
    );
  });

  it("paymentIntentId único solo entre los que existen: varios pendientes sin él conviven", async () => {
    const acc = await openAccount(t.ctx, (await user())._id);
    const dep = (sessionId: string, paymentIntentId?: string) => ({
      _id: newId(),
      ...auditCreate("system", now),
      cuenta_id: acc._id,
      sessionId,
      importeCents: 500,
      estado: "pendiente" as const,
      ...(paymentIntentId ? { paymentIntentId } : {}),
    });
    await collections(t.db).depositoStripe.insertMany([dep("cs_1"), dep("cs_2")]);
    await collections(t.db).depositoStripe.insertOne(dep("cs_3", "pi_1"));
    expect(await rejects(collections(t.db).depositoStripe.insertOne(dep("cs_4", "pi_1")))).toBe(
      true,
    );
    expect(await rejects(collections(t.db).depositoStripe.insertOne(dep("cs_1")))).toBe(true);
  });

  it("$jsonSchema: Mongo rechaza un saldo negativo, decimal o un movimiento a 0 aunque se salte el dominio", async () => {
    const u = await user();
    const acc = await openAccount(t.ctx, u._id);
    const raw = rawCol("cuenta");
    const base = { ...acc, _id: newId(), iban: "ES9121000418450200051332" };
    expect(await rejects(raw.insertOne({ ...base, saldoCents: -1 }))).toBe(true);
    expect(await rejects(raw.insertOne({ ...base, saldoCents: 10.5 }))).toBe(true);
    expect(await rejects(raw.updateOne({ _id: acc._id }, { $set: { saldoCents: -5 } }))).toBe(true);
    expect(await rejects(raw.insertOne({ ...base, estado: "pausada", saldoCents: 0 }))).toBe(true);
    const mov = {
      _id: newId(),
      ...auditCreate("system", now),
      cuenta_id: acc._id,
      operacionId: "o",
      idempotencyKey: "z0",
      fecha: now,
      importeCents: 0,
      ifCargo: false,
      tipo: "deposito",
      concepto: "x",
      saldoPosteriorCents: 0,
    };
    expect(await rejects(rawCol("movimiento").insertOne(mov))).toBe(true);
    expect(await rejects(raw.insertOne({ _id: newId() }))).toBe(true); // sin campos obligatorios ni auditoría
  });
});

describe("integridad referencial en la capa de servicio (FR-091)", () => {
  it("abrir cuenta para un usuario inexistente falla con NOT_FOUND y no crea nada", async () => {
    const before = await collections(t.db).cuenta.countDocuments({});
    await expect(openAccount(t.ctx, "fantasma")).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await collections(t.db).cuenta.countDocuments({})).toBe(before);
  });

  it("assertReferences acepta existentes y rechaza la primera que falta", async () => {
    const u = await user();
    await assertReferences(t.db, [{ collection: "usuario", id: u._id }]);
    await expect(
      assertReferences(t.db, [
        { collection: "usuario", id: u._id },
        { collection: "cuenta", id: "no-existe", label: "cuenta" },
      ]),
    ).rejects.toBeInstanceOf(DomainError);
  });

  it("toda entidad creada lleva auditoría (FR-090)", async () => {
    const u = await user();
    const acc = await openAccount(t.ctx, u._id, "admin-1");
    for (const doc of [u, acc]) {
      expect(doc.createdAt).toBeInstanceOf(Date);
      expect(doc.createdBy.length).toBeGreaterThan(0);
      expect(doc.updatedAt).toBeInstanceOf(Date);
      expect(doc.updatedBy.length).toBeGreaterThan(0);
    }
    expect(acc.createdBy).toBe("admin-1");
  });
});
