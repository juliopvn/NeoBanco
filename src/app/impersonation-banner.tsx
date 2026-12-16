import { collections } from "@/infrastructure/collections";
import { currentUserOrNull } from "@/infrastructure/http-auth";
import { getDb } from "@/infrastructure/mongo";
import { ExitImpersonation } from "./exit-impersonation";

/** FR-082: banner permanente mientras dura una impersonación; sin ella no se pinta nada. */
export async function ImpersonationBanner() {
  const user = await currentUserOrNull();
  if (!user?.impersonatedBy) return null;
  const target = await collections(await getDb()).usuario.findOne({ _id: user.userId });
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="impersonation-banner"
      style={{
        background: "#fff3cd",
        border: "2px solid #856404",
        padding: "0.75rem",
        position: "sticky",
        top: 0,
      }}
    >
      <strong>Modo impersonación (solo lectura):</strong> estás viendo NeoBanco como{" "}
      {target?.nombre ?? "otro usuario"}. No se puede hacer ninguna operación. <ExitImpersonation />
    </div>
  );
}
