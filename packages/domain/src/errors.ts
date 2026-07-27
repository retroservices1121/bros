import type { Venue } from "./instruments";

/** README 31 — Normalized venue error codes. */
export const VENUE_ERROR_CODES = [
  "VENUE_UNAVAILABLE",
  "RATE_LIMITED",
  "MARKET_NOT_FOUND",
  "MARKET_CLOSED",
  "INSUFFICIENT_BALANCE",
  "INSUFFICIENT_ALLOWANCE",
  "ORDER_REJECTED",
  "INVALID_SIGNATURE",
  "AUTH_EXPIRED",
  "PRICE_MOVED",
  "LIQUIDITY_CHANGED",
  "DUPLICATE_ORDER",
  "UNSUPPORTED_OPERATION",
  "GEOGRAPHIC_RESTRICTION",
  "UNKNOWN",
] as const;

export type VenueErrorCode = (typeof VENUE_ERROR_CODES)[number];

/** Error codes that must NOT be retried (README 32). */
const NON_RETRYABLE: ReadonlySet<VenueErrorCode> = new Set([
  "INVALID_SIGNATURE",
  "INSUFFICIENT_BALANCE",
  "INSUFFICIENT_ALLOWANCE",
  "MARKET_CLOSED",
  "MARKET_NOT_FOUND",
  "DUPLICATE_ORDER",
  "UNSUPPORTED_OPERATION",
  "GEOGRAPHIC_RESTRICTION",
]);

export interface VenueErrorContext {
  venue?: Venue;
  endpointClass?: string;
  httpStatus?: number;
  correlationId?: string;
  /** Safe, non-secret extra detail. */
  detail?: Record<string, unknown>;
}

/**
 * Normalized venue error. Carries a user-safe message and structured internal
 * context. Never place credentials or signatures in context (README 31).
 */
export class VenueError extends Error {
  readonly code: VenueErrorCode;
  readonly retryable: boolean;
  readonly context: VenueErrorContext;

  constructor(code: VenueErrorCode, message: string, context: VenueErrorContext = {}) {
    super(message);
    this.name = "VenueError";
    this.code = code;
    this.retryable = !NON_RETRYABLE.has(code);
    this.context = context;
  }

  /** A user-safe message that never leaks internal detail. */
  toUserMessage(): string {
    switch (this.code) {
      case "VENUE_UNAVAILABLE":
        return "The venue is temporarily unavailable. Please try again shortly.";
      case "RATE_LIMITED":
        return "Too many requests right now. Please wait a moment.";
      case "MARKET_NOT_FOUND":
        return "That market could not be found.";
      case "MARKET_CLOSED":
        return "This market is closed for trading.";
      case "INSUFFICIENT_BALANCE":
        return "Insufficient balance for this order.";
      case "INSUFFICIENT_ALLOWANCE":
        return "Token allowance is insufficient. Approve spending and retry.";
      case "ORDER_REJECTED":
        return "The venue rejected this order.";
      case "INVALID_SIGNATURE":
        return "The order signature was invalid.";
      case "AUTH_EXPIRED":
        return "Your session expired. Please reconnect and try again.";
      case "PRICE_MOVED":
        return "The price moved beyond the allowed threshold. Please review again.";
      case "LIQUIDITY_CHANGED":
        return "Liquidity changed. Please review the order again.";
      case "DUPLICATE_ORDER":
        return "This order was already submitted.";
      case "UNSUPPORTED_OPERATION":
        return "This operation is not supported for this venue.";
      case "GEOGRAPHIC_RESTRICTION":
        return "This action is not available in your region.";
      case "UNKNOWN":
      default:
        return "Something went wrong. Please try again.";
    }
  }

  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      retryable: this.retryable,
      context: this.context,
    };
  }
}

export function isVenueError(err: unknown): err is VenueError {
  return err instanceof VenueError;
}
