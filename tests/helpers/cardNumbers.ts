const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const ISO_DATE = /\d{4}-\d{2}-\d{2}T[\d:.]+Z/g;

/**
 * ¿Hay en este JSON algo que parezca un número de tarjeta (13 o más dígitos seguidos)?
 * Los identificadores (UUID) y las fechas ISO se descartan antes: un UUID puede acabar en 12 dígitos por azar.
 */
export function looksLikeCardNumber(json: string): boolean {
  return /\d{13,}/.test(json.replace(UUID, "").replace(ISO_DATE, ""));
}
