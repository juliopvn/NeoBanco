import { MongoServerError, type Db } from "mongodb";
import { auditCreate } from "@/domain/audit";
import { cuentaSchema, usuarioSchema, type CuentaDoc, type UsuarioDoc } from "@/domain/entities";
import { DomainError } from "@/domain/errors";
import { generateIbanEs } from "@/domain/iban";
import { newId } from "@/domain/ids";
import { collections } from "./collections";
import { assertReferences } from "./integrity";

type Ctx = { db: Db; now?: () => Date };
const nowOf = (ctx: Ctx) => (ctx.now ?? (() => new Date()))();

export async function createUser(
  ctx: Ctx,
  data: { dni?: string; nombre: string; email: string; role: "admin" | "usuario" },
  actor = "system",
): Promise<UsuarioDoc> {
  const doc = usuarioSchema.parse({
    _id: newId(),
    ...auditCreate(actor, nowOf(ctx)),
    ...data,
    email: data.email.trim().toLowerCase(),
  });
  try {
    await collections(ctx.db).usuario.insertOne(doc);
  } catch (e) {
    if (e instanceof MongoServerError && e.code === 11000) {
      throw new DomainError("VALIDATION_ERROR", "email o DNI ya registrados");
    }
    throw e;
  }
  return doc;
}

/** Abre una cuenta con saldo 0 e IBAN ES válido y único (FR-010). Las reglas de listado y cierre llegan en A.4. */
export async function openAccount(
  ctx: Ctx,
  usuarioId: string,
  actor = usuarioId,
): Promise<CuentaDoc> {
  await assertReferences(ctx.db, [{ collection: "usuario", id: usuarioId, label: "usuario" }]);
  for (let attempt = 0; attempt < 5; attempt++) {
    const doc = cuentaSchema.parse({
      _id: newId(),
      ...auditCreate(actor, nowOf(ctx)),
      usuario_id: usuarioId,
      iban: generateIbanEs(),
      saldoCents: 0,
      fecha: nowOf(ctx),
      estado: "abierta",
      version: 0,
    });
    try {
      await collections(ctx.db).cuenta.insertOne(doc);
      return doc;
    } catch (e) {
      if (!(e instanceof MongoServerError && e.code === 11000)) throw e; // IBAN repetido: se genera otro
    }
  }
  throw new Error("no se pudo generar un IBAN único");
}
