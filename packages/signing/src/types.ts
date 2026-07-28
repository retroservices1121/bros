import type {
  AmountType,
  DecimalString,
  InstrumentType,
  OrderSide,
  OrderStatus,
  OrderType,
  Venue,
} from "@app/domain";

export interface DraftInput {
  venueAccountId: string;
  venue: Venue;
  instrumentType: InstrumentType;
  externalMarketId: string;
  externalOutcomeId?: string;
  side: OrderSide;
  orderType: OrderType;
  amountType: AmountType;
  amount: DecimalString;
  limitPrice?: DecimalString;
  leverage?: DecimalString;
  reduceOnly?: boolean;
  takeProfit?: DecimalString;
  stopLoss?: DecimalString;
  source: "WEB" | "DISCORD" | "TELEGRAM";
  sourceContextId?: string;
  marketTitle?: string;
  outcomeLabel?: string;
}

/** Prediction-market pre-trade review numbers (README 12.3). */
export interface ReviewSummary {
  venue: Venue;
  marketTitle: string;
  outcomeLabel?: string;
  side: OrderSide;
  orderType: OrderType;
  price: DecimalString;
  amountUsd: DecimalString;
  estimatedShares: DecimalString;
  maxLoss: DecimalString;
  potentialPayout: DecimalString;
  potentialProfit: DecimalString;
  estimatedFees: DecimalString;
  priceImpactWarning?: string;
}

export interface DraftRecord extends DraftInput {
  id: string;
  userId: string;
  status: OrderStatus;
  reviewSummary?: ReviewSummary;
  /** Live price captured at signing-request time, for movement checks. */
  priceSnapshot?: DecimalString;
  orderFingerprint?: string;
  /** EIP-712 / transaction payload the wallet must sign (from prepareOrder). */
  signingPayload?: unknown;
  /** ISO expiry of the prepared order / signing window. */
  signingExpiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SigningRequest {
  token: string;
  draftId: string;
  signingPayload: unknown;
  orderFingerprint: string;
  expiresAt: string;
  review: ReviewSummary;
}

export interface SubmitResult {
  status: "SUBMITTED";
  externalOrderId: string;
  executionPrice?: string;
  receipt: unknown;
  idempotent: boolean;
}

export interface ConfirmationView {
  draftId: string;
  status: OrderStatus;
  review: ReviewSummary;
  signingPayload: unknown;
  /** Freshly re-fetched live price at confirmation time. */
  livePrice?: DecimalString;
  /** True if price moved beyond the configured threshold — requires re-review. */
  requiresReview: boolean;
  expiresAt: string;
}
