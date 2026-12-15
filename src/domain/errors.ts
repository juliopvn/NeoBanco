/** Catálogo de errores de negocio (03-specs/01 §1). */
export const ERROR_HTTP = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
  RATE_LIMITED: 429,
  TOKEN_INVALID: 400,
  INSUFFICIENT_FUNDS: 422,
  ACCOUNT_CLOSED: 422,
  SAME_ACCOUNT: 422,
  ACCOUNT_NOT_CLOSABLE: 422,
  CARD_LIMIT_EXCEEDED: 422,
  MANDATE_CANCELLED: 422,
  INVALID_TRANSITION: 409,
  IMPERSONATION_READ_ONLY: 403,
  INVALID_SIGNATURE: 400,
  IDEMPOTENCY_CONFLICT: 409,
} as const;

export type DomainErrorCode = keyof typeof ERROR_HTTP;

export class DomainError extends Error {
  readonly http: number;
  constructor(
    readonly code: DomainErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DomainError";
    this.http = ERROR_HTTP[code];
  }
}
