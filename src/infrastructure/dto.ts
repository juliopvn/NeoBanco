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

import type { DomiciliacionDoc, PagoTributoDoc, TributoDoc } from "@/domain/entities";

/** FR-051: cada mandato muestra el IBAN de su cuenta. */
export const mandatoDto = (m: DomiciliacionDoc, iban: string) => ({
  id: m._id,
  referenciaMandato: m.referenciaMandato,
  empresa: m.empresa,
  fecha: m.fecha.toISOString(),
  estado: m.estado,
  cuentaId: m.cuenta_id,
  iban,
});

export const tributoDto = (t: TributoDoc) => ({ id: t._id, emisora: t.emisora, ayto: t.ayto });

/** FR-062: cada pago muestra la cuenta con la que se pagó. */
export const pagoTributoDto = (p: PagoTributoDoc, iban: string) => ({
  id: p._id,
  tributoId: p.tributo_id,
  emisora: p.emisora,
  referencia: p.referencia,
  importeCents: p.importeCents,
  fecha: p.fecha.toISOString(),
  cuentaId: p.cuenta_id,
  iban,
  justificante: p.justificanteKey !== undefined,
});

import type { SolicitudPrestamoDoc } from "@/domain/entities";
import type { AmortizationRow } from "@/domain/prestamos";

/** FR-070, FR-078: la solicitud con su TIN y, en el detalle, el cuadro informativo. */
export const prestamoDto = (
  l: SolicitudPrestamoDoc,
  s: {
    tinPercent: number;
    cuotaMensualCents: number;
    totalInteresesCents: number;
    totalCents: number;
  },
  rows?: AmortizationRow[],
) => ({
  id: l._id,
  cuentaId: l.cuenta_id,
  fecha: l.fecha.toISOString(),
  cantidadCents: l.cantidadCents,
  meses: l.meses,
  tipo: l.tipo,
  estado: l.estado,
  motivoRechazo: l.motivoRechazo ?? null,
  tinPercent: s.tinPercent,
  cuotaMensualCents: s.cuotaMensualCents,
  totalInteresesCents: s.totalInteresesCents,
  totalCents: s.totalCents,
  documentos: (l.documentos ?? []).map((d) => ({
    id: d.id,
    nombre: d.nombre,
    contentType: d.contentType,
    sizeBytes: d.sizeBytes,
  })),
  ...(rows ? { cuadro: rows } : {}),
});

import type { UsuarioDoc } from "@/domain/entities";

/** FR-080: el admin ve nombre, email y rol de cada usuario; nunca el DNI. */
export const usuarioAdminDto = (u: UsuarioDoc, cuentas: number) => ({
  id: u._id,
  nombre: u.nombre,
  email: u.email,
  role: u.role,
  cuentas,
});
export const cuentaAdminDto = (c: CuentaDoc, titular: string) => ({ ...cuentaDto(c), titular });
export const prestamoAdminDto = (l: SolicitudPrestamoDoc, solicitante: string) => ({
  id: l._id,
  solicitante,
  usuarioId: l.usuario_id,
  fecha: l.fecha.toISOString(),
  cantidadCents: l.cantidadCents,
  meses: l.meses,
  tipo: l.tipo,
  estado: l.estado,
  documentos: (l.documentos ?? []).map((d) => ({ id: d.id, nombre: d.nombre })),
});
export const mandatoAdminDto = (m: DomiciliacionDoc, iban: string) => mandatoDto(m, iban);
