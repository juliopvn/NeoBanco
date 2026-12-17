import type { Db } from "mongodb";
import type {
  AuditoriaImpersonacionDoc,
  CuentaDoc,
  DepositoStripeDoc,
  DomiciliacionDoc,
  MagicLinkTokenDoc,
  MovimientoDoc,
  PagoTributoDoc,
  SolicitudPrestamoDoc,
  TarjetaDoc,
  TarjetaMovimientoDoc,
  TributoDoc,
  UsuarioDoc,
} from "@/domain/entities";

export const COLLECTIONS = [
  "usuario",
  "cuenta",
  "movimiento",
  "tarjeta",
  "tarjetaMovimiento",
  "domiciliacion",
  "tributo",
  "pagoTributo",
  "solicitudPrestamo",
  "depositoStripe",
  "magicLinkToken",
  "auditoriaImpersonacion",
] as const;
export type CollectionName = (typeof COLLECTIONS)[number];

export function collections(db: Db) {
  return {
    usuario: db.collection<UsuarioDoc>("usuario"),
    cuenta: db.collection<CuentaDoc>("cuenta"),
    movimiento: db.collection<MovimientoDoc>("movimiento"),
    tarjeta: db.collection<TarjetaDoc>("tarjeta"),
    tarjetaMovimiento: db.collection<TarjetaMovimientoDoc>("tarjetaMovimiento"),
    domiciliacion: db.collection<DomiciliacionDoc>("domiciliacion"),
    tributo: db.collection<TributoDoc>("tributo"),
    pagoTributo: db.collection<PagoTributoDoc>("pagoTributo"),
    solicitudPrestamo: db.collection<SolicitudPrestamoDoc>("solicitudPrestamo"),
    depositoStripe: db.collection<DepositoStripeDoc>("depositoStripe"),
    magicLinkToken: db.collection<MagicLinkTokenDoc>("magicLinkToken"),
    auditoriaImpersonacion: db.collection<AuditoriaImpersonacionDoc>("auditoriaImpersonacion"),
  };
}
