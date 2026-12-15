import type { CuentaDoc, MovimientoDoc } from "@/domain/entities";

/** Lo que sale por la API: sin campos internos (auditoría, versión, usuario_id). */
export const cuentaDto = (c: CuentaDoc) => ({
  id: c._id,
  iban: c.iban,
  saldoCents: c.saldoCents,
  estado: c.estado,
  fecha: c.fecha.toISOString(),
});

export const movimientoDto = (m: MovimientoDoc) => ({
  id: m._id,
  operacionId: m.operacionId,
  fecha: m.fecha.toISOString(),
  importeCents: m.importeCents,
  tipo: m.tipo,
  concepto: m.concepto,
  saldoPosteriorCents: m.saldoPosteriorCents,
});
