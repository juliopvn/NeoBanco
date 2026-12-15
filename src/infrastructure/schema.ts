import type { Db, Document, IndexDescription } from "mongodb";
import { COLLECTIONS, type CollectionName } from "./collections";

const INT = ["int", "long"];
const audit = {
  createdAt: { bsonType: "date" },
  createdBy: { bsonType: "string" },
  updatedAt: { bsonType: "date" },
  updatedBy: { bsonType: "string" },
};
const AUDIT_REQUIRED = ["createdAt", "createdBy", "updatedAt", "updatedBy"];

/** Validación `$jsonSchema` por colección: defensa en profundidad bajo la validación zod del dominio. */
function jsonSchema(required: string[], properties: Document): Document {
  return {
    $jsonSchema: {
      bsonType: "object",
      required: ["_id", ...AUDIT_REQUIRED, ...required],
      properties: { _id: { bsonType: "string" }, ...audit, ...properties },
    },
  };
}
const str = { bsonType: "string" };
const date = { bsonType: "date" };
const cents = (min?: number) => ({ bsonType: INT, ...(min === undefined ? {} : { minimum: min }) });

export const VALIDATORS: Record<CollectionName, Document> = {
  usuario: {
    $and: [
      jsonSchema(["nombre", "email", "role"], {
        dni: { bsonType: "string", pattern: "^\\d{8}[A-Z]$" },
        nombre: str,
        email: str,
        role: { enum: ["admin", "usuario"] },
      }),
      // v0.4: el DNI es obligatorio salvo para el admin.
      { $or: [{ role: "admin" }, { dni: { $type: "string" } }] },
    ],
  },
  cuenta: jsonSchema(["usuario_id", "iban", "saldoCents", "fecha", "estado", "version"], {
    usuario_id: str,
    iban: { bsonType: "string", pattern: "^ES\\d{22}$" },
    saldoCents: cents(0), // FR-027
    fecha: date,
    estado: { enum: ["abierta", "cerrada"] },
    version: cents(0),
  }),
  movimiento: {
    $and: [
      jsonSchema(
        [
          "cuenta_id",
          "operacionId",
          "idempotencyKey",
          "fecha",
          "importeCents",
          "ifCargo",
          "tipo",
          "concepto",
          "saldoPosteriorCents",
        ],
        {
          cuenta_id: str,
          operacionId: str,
          idempotencyKey: str,
          fecha: date,
          importeCents: cents(),
          ifCargo: { bsonType: "bool" },
          tipo: {
            enum: [
              "transferencia",
              "deposito",
              "retirada",
              "tarjeta",
              "domiciliacion",
              "tributo",
              "prestamo",
            ],
          },
          concepto: str,
          saldoPosteriorCents: cents(0),
        },
      ),
      { importeCents: { $ne: 0 } },
    ],
  },
  tarjeta: jsonSchema(["cuenta_id", "tipo", "last4", "limiteCents", "estado"], {
    cuenta_id: str,
    tipo: { enum: ["debito", "credito"] },
    last4: { bsonType: "string", pattern: "^\\d{4}$" },
    limiteCents: cents(1),
    estado: { enum: ["activa", "cancelada"] },
  }),
  tarjetaMovimiento: jsonSchema(["tarjeta_id", "importeCents", "concepto", "fecha"], {
    tarjeta_id: str,
    importeCents: cents(1),
    concepto: str,
    fecha: date,
    movimiento_id: str,
  }),
  domiciliacion: jsonSchema(["cuenta_id", "referenciaMandato", "empresa", "fecha", "estado"], {
    cuenta_id: str,
    referenciaMandato: str,
    empresa: str,
    fecha: date,
    estado: { enum: ["activa", "cancelada"] },
  }),
  tributo: jsonSchema(["emisora", "ayto"], { emisora: str, ayto: str }),
  pagoTributo: jsonSchema(
    ["tributo_id", "cuenta_id", "emisora", "referencia", "importeCents", "fecha", "movimiento_id"],
    {
      tributo_id: str,
      cuenta_id: str,
      emisora: str,
      referencia: str,
      importeCents: cents(1),
      fecha: date,
      movimiento_id: str,
      justificanteKey: str,
    },
  ),
  solicitudPrestamo: jsonSchema(
    ["usuario_id", "cuenta_id", "fecha", "cantidadCents", "meses", "tipo", "estado"],
    {
      usuario_id: str,
      cuenta_id: str,
      fecha: date,
      cantidadCents: cents(1),
      meses: cents(1),
      tipo: { enum: ["personal", "coche", "hipoteca"] },
      estado: { enum: ["solicitado", "aprobado", "rechazado", "aceptado", "expirado"] },
      validadoPor: str,
      motivoRechazo: str,
    },
  ),
  depositoStripe: jsonSchema(["cuenta_id", "sessionId", "importeCents", "estado"], {
    cuenta_id: str,
    sessionId: str,
    paymentIntentId: str,
    importeCents: cents(1),
    estado: { enum: ["pendiente", "completado", "fallido"] },
    movimiento_id: str,
  }),
  magicLinkToken: jsonSchema(["usuario_id", "tokenHash", "expiraEn"], {
    usuario_id: str,
    tokenHash: str,
    expiraEn: date,
    usadoEn: date,
  }),
  auditoriaImpersonacion: jsonSchema(["admin_id", "usuario_id", "inicio", "acciones"], {
    admin_id: str,
    usuario_id: str,
    inicio: date,
    fin: date,
    acciones: { bsonType: "array", items: str },
  }),
};

export const INDEXES: Record<CollectionName, IndexDescription[]> = {
  usuario: [
    { key: { email: 1 }, name: "uq_email", unique: true },
    {
      key: { dni: 1 },
      name: "uq_dni",
      unique: true,
      partialFilterExpression: { dni: { $type: "string" } },
    },
  ],
  cuenta: [
    { key: { iban: 1 }, name: "uq_iban", unique: true },
    { key: { usuario_id: 1 }, name: "ix_usuario" },
  ],
  movimiento: [
    { key: { idempotencyKey: 1, cuenta_id: 1 }, name: "uq_idempotency_cuenta", unique: true },
    { key: { cuenta_id: 1, createdAt: -1 }, name: "ix_cuenta_fecha" },
    { key: { operacionId: 1 }, name: "ix_operacion" },
  ],
  tarjeta: [{ key: { cuenta_id: 1 }, name: "ix_cuenta" }],
  tarjetaMovimiento: [{ key: { tarjeta_id: 1, fecha: -1 }, name: "ix_tarjeta_fecha" }],
  domiciliacion: [
    { key: { referenciaMandato: 1 }, name: "uq_mandato", unique: true },
    { key: { cuenta_id: 1 }, name: "ix_cuenta" },
  ],
  tributo: [],
  pagoTributo: [{ key: { cuenta_id: 1, fecha: -1 }, name: "ix_cuenta_fecha" }],
  solicitudPrestamo: [
    { key: { usuario_id: 1 }, name: "ix_usuario" },
    { key: { estado: 1 }, name: "ix_estado" },
  ],
  depositoStripe: [
    { key: { sessionId: 1 }, name: "uq_session", unique: true },
    // paymentIntentId solo existe cuando Stripe lo informa: único únicamente entre los que lo tienen.
    {
      key: { paymentIntentId: 1 },
      name: "uq_payment_intent",
      unique: true,
      partialFilterExpression: { paymentIntentId: { $type: "string" } },
    },
  ],
  magicLinkToken: [
    { key: { tokenHash: 1 }, name: "uq_token", unique: true },
    { key: { expiraEn: 1 }, name: "ttl_expira", expireAfterSeconds: 0 },
  ],
  auditoriaImpersonacion: [{ key: { admin_id: 1, inicio: -1 }, name: "ix_admin" }],
};

/** Crea colecciones, validadores e índices. Idempotente: se puede ejecutar en cada arranque o seed (spec 03.4). */
export async function ensureSchema(db: Db): Promise<void> {
  const existing = new Set(
    (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name),
  );
  for (const name of COLLECTIONS) {
    const validator = VALIDATORS[name];
    if (existing.has(name)) {
      await db.command({
        collMod: name,
        validator,
        validationLevel: "strict",
        validationAction: "error",
      });
    } else {
      await db.createCollection(name, {
        validator,
        validationLevel: "strict",
        validationAction: "error",
      });
    }
    for (const index of INDEXES[name]) {
      try {
        await db.collection(name).createIndexes([index]);
      } catch (e) {
        // Un índice con el mismo nombre y otras opciones (p. ej. v0.4: `uq_dni` pasa a parcial) se recrea.
        const code = (e as { code?: number }).code;
        if ((code !== 85 && code !== 86) || !index.name) throw e;
        await db.collection(name).dropIndex(index.name);
        await db.collection(name).createIndexes([index]);
      }
    }
  }
}
