import { formatCents } from "@/domain/money";

/** Etiqueta de estado: el texto es el estado de la spec; el color solo lo refuerza (data-estado, ver globals.css). */
export function Estado({ value }: { value: string }) {
  return (
    <span className="etiqueta" data-estado={value}>
      {value}
    </span>
  );
}

/** Importe en céntimos; los negativos (cargos) y los positivos (abonos) se distinguen por color y por el signo. */
export function Money({ cents, signed = false }: { cents: number; signed?: boolean }) {
  return (
    <span
      className="importe"
      data-signo={signed ? (cents < 0 ? "neg" : cents > 0 ? "pos" : "cero") : "neutro"}
    >
      {formatCents(cents)}
    </span>
  );
}
