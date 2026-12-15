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

import type { TarjetaDoc, TarjetaMovimientoDoc } from "@/domain/entities";
import { maskCard } from "@/domain/tarjetas";

/** FR-041: solo la máscara y los últimos 4 dígitos; nunca un número completo. */
export const tarjetaDto = (t: TarjetaDoc, consumoCents: number) => ({
  id: t._id,
  cuentaId: t.cuenta_id,
  tipo: t.tipo,
  numero: maskCard(t.last4),
  last4: t.last4,
  limiteCents: t.limiteCents,
  estado: t.estado,
  ...(t.tipo === "credito" ? { dispuestoCents: consumoCents } : { gastadoHoyCents: consumoCents }),
});

export const tarjetaMovimientoDto = (m: TarjetaMovimientoDoc) => ({
  id: m._id,
  fecha: m.fecha.toISOString(),
  concepto: m.concepto,
  importeCents: m.importeCents,
  liquidado: m.movimiento_id !== undefined,
});
