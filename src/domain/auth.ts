/** Reglas puras de autenticación (FR-001–FR-009, ADR-003). */

export type Role = "admin" | "usuario";
export type SessionUser = { userId: string; role: Role };

const DAY_MS = 24 * 60 * 60 * 1000;
/** FR-005: la sesión dura 7 días; con edad >= 7 días ya no es válida (AC-FR-005-2). */
export const SESSION_DAYS = 7;
/** FR-006 / NFR-006: 5 solicitudes por email en 15 minutos. */
export const MAGIC_LINK_RATE = { max: 5, windowMinutes: 15 } as const;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** FR-003/FR-004: el token vale mientras no esté usado y su edad sea < TTL (AC-FR-003-1: 14 sí, 15 no). */
export function magicLinkIsValid(
  t: { createdAt: Date; usadoEn?: Date },
  ttlMinutes: number,
  now: Date,
): boolean {
  const ageMs = now.getTime() - t.createdAt.getTime();
  return !t.usadoEn && ageMs >= 0 && ageMs < ttlMinutes * 60_000;
}

export function sessionIsValid(issuedAt: Date, now: Date): boolean {
  const ageMs = now.getTime() - issuedAt.getTime();
  return ageMs >= 0 && ageMs < SESSION_DAYS * DAY_MS;
}

/** FR-008: un usuario solo opera sus propias cuentas. */
export function ownsAccount(user: SessionUser, cuentaUsuarioId: string): boolean {
  return user.userId === cuentaUsuarioId;
}

export function rateLimitExceeded(recentCount: number): boolean {
  return recentCount >= MAGIC_LINK_RATE.max;
}
