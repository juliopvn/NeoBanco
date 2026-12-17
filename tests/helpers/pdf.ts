import { inflateSync } from "node:zlib";

/** Contenido de las páginas de un PDF de pdf-lib: descomprime los streams y devuelve el texto de dibujo. */
export function pdfContent(bytes: Uint8Array): string {
  const raw = Buffer.from(bytes);
  const text = raw.toString("latin1");
  const parts: string[] = [];
  const re = /stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const start = m.index + m[0].length;
    const end = text.indexOf("endstream", start);
    if (end < 0) break;
    const chunk = raw.subarray(start, end);
    try {
      parts.push(inflateSync(chunk).toString("latin1"));
    } catch {
      parts.push(chunk.toString("latin1"));
    }
  }
  return parts.join("\n");
}

/** ¿Dibuja el PDF este texto? pdf-lib escribe las cadenas como hexadecimal con los códigos de la fuente (ASCII → ASCII). */
export function pdfHasText(bytes: Uint8Array, needle: string): boolean {
  const hex = Buffer.from(needle, "latin1").toString("hex").toUpperCase();
  return pdfContent(bytes).toUpperCase().includes(hex);
}
