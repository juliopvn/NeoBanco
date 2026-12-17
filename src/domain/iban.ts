/** IBAN español: 24 caracteres, control mod-97 == 1 (FR-010, BR-09). */
export function isValidIbanEs(iban: string): boolean {
  if (!/^ES\d{22}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  const numeric = rearranged.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rem = 0;
  for (const ch of numeric) rem = (rem * 10 + Number(ch)) % 97;
  return rem === 1;
}

/** Construye un IBAN ES válido a partir de un BBAN de 20 dígitos. */
export function ibanEsFromBban(bban20: string): string {
  if (!/^\d{20}$/.test(bban20)) throw new RangeError("el BBAN debe tener 20 dígitos");
  let rem = 0;
  for (const ch of bban20 + "142800") rem = (rem * 10 + Number(ch)) % 97; // ES = 14 28, control 00
  const iban = `ES${String(98 - rem).padStart(2, "0")}${bban20}`;
  if (!isValidIbanEs(iban)) throw new Error("IBAN generado inválido");
  return iban;
}

/** Genera un IBAN ES válido con dígitos aleatorios (la unicidad la garantiza el índice único). */
export function generateIbanEs(
  randomDigit: () => number = () => Math.floor(Math.random() * 10),
): string {
  let bban = "";
  for (let i = 0; i < 20; i++) bban += String(randomDigit());
  return ibanEsFromBban(bban);
}
