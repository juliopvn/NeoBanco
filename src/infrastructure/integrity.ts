import type { ClientSession, Db } from "mongodb";
import { DomainError } from "@/domain/errors";
import type { CollectionName } from "./collections";

export type Ref = { collection: CollectionName; id: string; label?: string };

/**
 * Integridad referencial en la capa de servicio (FR-091): Mongo no la impone.
 * Falla con NOT_FOUND si alguna referencia no existe.
 */
export async function assertReferences(
  db: Db,
  refs: readonly Ref[],
  session?: ClientSession,
): Promise<void> {
  for (const ref of refs) {
    const found = await db
      .collection<{ _id: string }>(ref.collection)
      .findOne({ _id: ref.id }, { session, projection: { _id: 1 } });
    if (!found)
      throw new DomainError("NOT_FOUND", `${ref.label ?? ref.collection} inexistente: ${ref.id}`);
  }
}
