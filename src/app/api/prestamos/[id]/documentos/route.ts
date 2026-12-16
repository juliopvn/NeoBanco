import { NextResponse } from "next/server";
import { DomainError } from "@/domain/errors";
import { DOC_MAX_BYTES } from "@/domain/prestamos";
import { problem, requireUser } from "@/infrastructure/http-auth";
import { addLoanDocument } from "@/infrastructure/loans";
import { getContext } from "@/infrastructure/mongo";
import { getStorage } from "@/infrastructure/storage";

export const dynamic = "force-dynamic";

/** Multipart con un campo `archivo`. Se comprueba el tamaño antes de leer el cuerpo entero. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("usuario");
    const { id } = await params;
    const declared = Number(req.headers.get("content-length") ?? 0);
    if (declared > DOC_MAX_BYTES + 64 * 1024)
      throw new DomainError("VALIDATION_ERROR", "el archivo supera los 4 MB");
    const form = await req.formData().catch(() => null);
    const file = form?.get("archivo");
    if (!(file instanceof File))
      throw new DomainError("VALIDATION_ERROR", "falta el archivo (campo «archivo»)");
    const doc = await addLoanDocument(await getContext(), getStorage(), user, id, {
      name: file.name,
      contentType: file.type,
      bytes: new Uint8Array(await file.arrayBuffer()),
    });
    return NextResponse.json(
      { id: doc.id, nombre: doc.nombre, contentType: doc.contentType, sizeBytes: doc.sizeBytes },
      { status: 201 },
    );
  } catch (e) {
    return problem(e);
  }
}
