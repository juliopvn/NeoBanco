/** Identificadores como cadenas UUID: el dominio no depende del driver de Mongo (NFR-013). */
export function newId(): string {
  return globalThis.crypto.randomUUID();
}
