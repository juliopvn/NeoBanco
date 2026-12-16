import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { receiptLines, type ReceiptData } from "@/domain/tributos";

/** PDF de una página con el justificante (FR-064). Texto plano en Helvetica; sin datos personales. */
export async function buildReceiptPdf(data: ReceiptData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Justificante ${data.pagoId}`);
  pdf.setProducer("NeoBanco");
  // Fechas del documento fijas al pago: regenerar el justificante produce el mismo contenido.
  pdf.setCreationDate(data.fecha);
  pdf.setModificationDate(data.fecha);
  const page = pdf.addPage([595, 842]); // A4
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  // La referencia la escribe el usuario: lo que Helvetica (WinAnsi) no puede dibujar se sustituye por "?".
  const supported = new Set(regular.getCharacterSet());
  const safe = (text: string) =>
    [...text].map((ch) => (supported.has(ch.codePointAt(0)!) ? ch : "?")).join("");
  let y = 780;
  receiptLines(data).forEach((raw, i) => {
    const line = safe(raw);
    page.drawText(line, {
      x: 56,
      y,
      size: i === 0 ? 18 : 12,
      font: i === 0 ? bold : regular,
      color: rgb(0, 0, 0),
    });
    y -= i === 0 ? 34 : 20;
  });
  return pdf.save({ useObjectStreams: false });
}
