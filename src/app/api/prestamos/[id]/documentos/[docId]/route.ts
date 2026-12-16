import { problem, requireUser } from "@/infrastructure/http-auth";
import { getLoanDocument } from "@/infrastructure/loans";
import { getContext } from "@/infrastructure/mongo";
import { getStorage } from "@/infrastructure/storage";

export const dynamic = "force-dynamic";

/** El solicitante y el admin (que valida la solicitud) pueden descargar; nadie más. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; docId: string }> },
) {
  try {
    const actor = await requireUser();
    const { id, docId } = await params;
    const { bytes, doc } = await getLoanDocument(
      await getContext(),
      getStorage(),
      actor,
      id,
      docId,
    );
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": doc.contentType,
        "Content-Disposition": `attachment; filename="${doc.nombre}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return problem(e);
  }
}
