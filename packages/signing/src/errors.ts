export type OrderFlowErrorCode =
  | "DRAFT_NOT_FOUND"
  | "INVALID_STATE"
  | "VALIDATION_ERROR"
  | "TOKEN_NOT_FOUND"
  | "TOKEN_EXPIRED"
  | "TOKEN_CONSUMED"
  | "TOKEN_MISMATCH"
  | "IDEMPOTENCY_CONFLICT"
  | "SIGNATURE_INVALID"
  | "PRICE_MOVED"
  | "BLOCKED_BY_RISK";

export class OrderFlowError extends Error {
  readonly code: OrderFlowErrorCode;

  constructor(code: OrderFlowErrorCode, message: string) {
    super(message);
    this.name = "OrderFlowError";
    this.code = code;
  }
}

export function isOrderFlowError(err: unknown): err is OrderFlowError {
  return err instanceof OrderFlowError;
}
